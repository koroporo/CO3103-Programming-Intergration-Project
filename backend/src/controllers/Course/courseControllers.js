const courseService = require("../../services/Course/courseServices");
const pool = require("../../db");

async function searchCourses(req, res) {
    try {
        const result = await courseService.searchCourses({
            search: req.query.search ?? "",
            skill: req.query.skill,
            band: req.query.band,
            page: req.query.page,
            limit: req.query.limit
        });
        return res.json(result);
    } catch (error) {
        if (error.statusCode === 400) {
            return res.status(400).json({ error: error.message });
        }

        console.error("Failed to search courses:", error);
        return res.status(500).json({ error: "Failed to search courses" });
    }
}
async function createCourse(req, res) {
  const createdCourse = await courseService.createCourse(req.body, req.user);

  res.status(201).json({
    message: "Course created successfully",
    data: createdCourse,
  });
}

async function createChapter(req, res) {
  const createdChapter = await courseService.createChapter(req.body, req.user);

  res.status(201).json({
    message: "Chapter created successfully",
    data: createdChapter,
  });
}

async function createLesson(req, res) {
  const createdLesson = await courseService.createLesson(req.body, req.user);

  res.status(201).json({
    message: "Lesson created successfully",
    data: createdLesson,
  });
}

async function createMaterial(req, res) {
  const createdMaterial = await courseService.createMaterial(
    req.body,
    req.user,
  );

  res.status(201).json({
    message: "Material created successfully",
    data: createdMaterial,
  });
}
 
// GET course

async function getCourse(req, res) {
  const course = await courseService.getCourse(req.params.id);

  res.json({
    message: "Course fetched successfully",
    data: course,
  });
}

async function getCoursesByUserId(req, res) {
  try {
    if (
      req.user &&
      req.user.role === "learner" &&
      String(req.user.id) !== req.params.user_id
    ) {
      res
        .status(403)
        .json({ message: "Forbidden: You can only access your own courses" });
      return;
    }

    const courses = await courseService.getCoursesByUserId(req.params.user_id);

    res.status(200).json({
      message: "Courses fetched successfully",
      data: courses,
    });
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message });
  }
}

async function getChapters(req, res) {
  const chapters = await courseService.getChapters(req.params.id);

  res.json({
    message: "Chapters fetched successfully",
    data: chapters,
  });
}

async function getChapter(req, res) {
  const chapter = await courseService.getChapter(req.params.id);

  res.json({
    message: "Chapter fetched successfully",
    data: chapter,
  });
}

async function getLessons(req, res) {
  const lessons = await courseService.getLessons(req.params.id);

  res.json({
    message: "Lessons fetched successfully",
    data: lessons,
  });
}

async function getLesson(req, res) {
  const lesson = await courseService.getLesson(req.params.id);

  res.json({
    message: "Lesson fetched successfully",
    data: lesson,
  });
}

async function getMaterials(req, res) {
  const materials = await courseService.getMaterials(req.params.id);

  res.json({
    message: "Materials fetched successfully",
    data: materials,
  });
}

async function getMaterial(req, res) {
  const material = await courseService.getMaterial(req.params.id);

  res.json({
    message: "Material fetched successfully",
    data: material,
  });
}

async function getChaptersByCourseId(req, res) {
  try {
    const { courseId } = req.params;

    const result = await pool.query(
      `SELECT
         ch.id,
         ch.course_id,
         ch.title,
         ch.position,
         c.title AS course_title
       FROM chapters ch
       JOIN courses c ON c.id = ch.course_id
       WHERE ch.course_id = $1
       ORDER BY ch.position`,
      [courseId]
    );

    return res.status(200).json({
      message: "Chapters fetched successfully",
      data: result.rows
    });
  } catch (error) {
    console.error("Error fetching chapters:", error);

    return res.status(500).json({
      message: "Failed to fetch chapters"
    });
  }
}

async function getLessonContent(req, res) {
  try {
    const lesson = await courseService.getLessonContent(
      req.params.courseId,
      req.params.lessonId,
    );

    return res.json({
      message: "Lesson content fetched successfully",
      data: lesson,
    });
  } catch (error) {
    return res.status(error.statusCode || 500).json({
      message: error.message || "Failed to fetch lesson content",
    });
  }
}

// PUBLISH
// PUBLISH COURSE
async function publishCourse(req, res) {
  try {
    const courseId = req.params.courseId;
    const instructorId = req.user.id;

    const result = await pool.query(
      `
      UPDATE courses
      SET status = 'published',
          updated_at = NOW()
      WHERE id = $1
        AND instructor_id = $2
        AND status = 'draft'
      RETURNING *
      `,
      [courseId, instructorId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        message: "Course not found or cannot be published",
      });
    }

    return res.status(200).json({
      message: "Course published successfully",
      data: result.rows[0],
    });

  } catch (error) {
    console.error("Publish course error:", error);

    return res.status(500).json({
      message: "Failed to publish course",
    });
  }
}

// PUBLISH LESSON
async function publishLesson(req, res) {
  try {
    const lessonId = req.params.lessonId;

    const result = await pool.query(
      `
      UPDATE lessons
      SET status = 'published',
          updated_at = NOW()
      WHERE id = $1
        AND status = 'draft'
      RETURNING *
      `,
      [lessonId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        message: "Lesson not found or cannot be published",
      });
    }

    return res.status(200).json({
      message: "Lesson published successfully",
      data: result.rows[0],
    });

  } catch (error) {
    console.error("Publish lesson error:", error);

    return res.status(500).json({
      message: "Failed to publish lesson",
    });
  }
}

// POST MATERIAL AND VIDEO
// POST: Add video to a lesson
async function createLessonVideo(req, res) {
  try {
    const lessonId = req.params.lessonId;

    const {
      video_url,
      duration_seconds,
    } = req.body;

    if (!video_url || !video_url.trim()) {
      return res.status(400).json({
        message: "Video URL is required",
      });
    }

    if (!duration_seconds || duration_seconds <= 0) {
      return res.status(400).json({
        message: "Video duration must be greater than 0",
      });
    }

    // Check lesson exists
    const lessonResult = await pool.query(
      `
      SELECT id
      FROM lessons
      WHERE id = $1
      `,
      [lessonId],
    );

    if (lessonResult.rows.length === 0) {
      return res.status(404).json({
        message: "Lesson not found",
      });
    }

    // Check if lesson already has a video
    const existingVideo = await pool.query(
      `
      SELECT id
      FROM videos
      WHERE lesson_id = $1
      `,
      [lessonId],
    );

    if (existingVideo.rows.length > 0) {
      return res.status(409).json({
        message: "This lesson already has a video",
      });
    }

    const result = await pool.query(
      `
      INSERT INTO videos (
        lesson_id,
        video_url,
        duration_seconds,
        created_at
      )
      VALUES ($1, $2, $3, NOW())
      RETURNING *
      `,
      [
        lessonId,
        video_url.trim(),
        duration_seconds,
      ],
    );

    return res.status(201).json({
      message: "Lesson video created successfully",
      data: result.rows[0],
    });

  } catch (error) {
    console.error("Create lesson video error:", error);

    return res.status(500).json({
      message: "Failed to create lesson video",
    });
  }
}

// Post material files
// POST: Add material to a lesson
async function createLessonMaterial(req, res) {
  try {
    const lessonId = req.params.lessonId;

    if (!req.file) {
      return res.status(400).json({
        message: "Material file is required",
      });
    }

    const title = req.body.title || req.file.originalname;

    // Check lesson exists
    const lessonResult = await pool.query(
      `
      SELECT id
      FROM lessons
      WHERE id = $1
      `,
      [lessonId],
    );

    if (lessonResult.rows.length === 0) {
      return res.status(404).json({
        message: "Lesson not found",
      });
    }

    // Get next material position
    const positionResult = await pool.query(
      `
      SELECT COALESCE(MAX(position), 0) + 1 AS position
      FROM lesson_materials
      WHERE lesson_id = $1
      `,
      [lessonId],
    );

    const position = positionResult.rows[0].position;

    const result = await pool.query(
      `
      INSERT INTO lesson_materials (
        lesson_id,
        title,
        material_type,
        resource_url,
        mime_type,
        is_required,
        position
      )
      VALUES ($1, $2, 'file', $3, $4, $5, $6)
      RETURNING *
      `,
      [
        lessonId,
        title,
         `uploads/materials/${req.file.filename}`,
        req.file.mimetype,
        true,
        position,
      ],
    );

    return res.status(201).json({
      message: "Lesson material created successfully",
      data: result.rows[0],
    });

  } catch (error) {
    console.error("Create lesson material error:", error);

    return res.status(500).json({
      message: "Failed to create lesson material",
    });
  }
}


module.exports = {
  getCourse,
  getCoursesByUserId,
  getChapters,
  getChapter,
  getLessons,
  getLesson,
  getMaterials,
  getMaterial,
  getChaptersByCourseId,
  searchCourses,
  createCourse,
  createChapter,
  createLesson,
  createMaterial,
  getLessonContent,
  publishCourse,
  publishLesson,
  createLessonVideo,
  createLessonMaterial
};
