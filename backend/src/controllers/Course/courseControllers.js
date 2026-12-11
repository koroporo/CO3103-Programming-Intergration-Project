const courseService = require("../../services/Course/courseServices");
const courseModel = require("../../models/Course/courseModels");
const pool = require("../../db");
const fs = require("node:fs/promises");

function isClientError(error) {
  return error.statusCode >= 400 && error.statusCode < 500;
}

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
  const body = {
    ...req.body,

    prerequisite_skills: JSON.parse(
      req.body.prerequisite_skills || "[]"
    ),

    expected_output_skills: JSON.parse(
      req.body.expected_output_skills || "[]"
    ),

    thumbnail_url: req.file
      ? `/uploads/courses/${req.file.filename}`
      : "/course-assets/default-cover.jpg",
  };

  const createdCourse = await courseService.createCourse(
    body,
    req.user
  );

  res.status(201).json({
    message: "Course created successfully",
    data: createdCourse,
  });
}

async function updateCourse(req, res) {
  try {
    const updatedCourse = await courseService.updateCourse(
      req.params.courseId,
      req.body,
      req.user,
    );

    return res.status(200).json({
      message: "Course updated successfully",
      data: updatedCourse,
    });
  } catch (error) {
    if (isClientError(error)) {
      return res.status(error.statusCode).json({ message: error.message });
    }

    console.error("Update course error:", error);
    return res.status(500).json({ message: "Failed to update course" });
  }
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

async function updateLesson(req, res) {
  try {
    const updatedLesson = await courseService.updateLesson(
      req.params.lessonId,
      req.body,
      req.user,
    );

    return res.status(200).json({
      message: "Lesson updated successfully",
      data: updatedLesson,
    });
  } catch (error) {
    if (isClientError(error)) {
      return res.status(error.statusCode).json({ message: error.message });
    }

    console.error("Update lesson error:", error);
    return res.status(500).json({ message: "Failed to update lesson" });
  }
}

async function updateChapterPosition(req, res) {
  try {
    const updatedChapter = await courseService.updateChapterPosition(
      req.params.chapterId,
      req.body,
      req.user,
    );

    return res.status(200).json({
      message: "Chapter position updated successfully",
      data: updatedChapter,
    });
  } catch (error) {
    if (isClientError(error)) {
      return res.status(error.statusCode).json({ message: error.message });
    }

    console.error("Update chapter position error:", error);
    return res.status(500).json({ message: "Failed to update chapter position" });
  }
}

async function updateLessonPosition(req, res) {
  try {
    const updatedLesson = await courseService.updateLessonPosition(
      req.params.lessonId,
      req.body,
      req.user,
    );

    return res.status(200).json({
      message: "Lesson position updated successfully",
      data: updatedLesson,
    });
  } catch (error) {
    if (isClientError(error)) {
      return res.status(error.statusCode).json({ message: error.message });
    }

    console.error("Update lesson position error:", error);
    return res.status(500).json({ message: "Failed to update lesson position" });
  }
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

async function authorizeLessonOwner(req, res, next) {
  try {
    const lesson = await courseService.getLesson(req.params.lessonId);
    if (String(lesson.instructor_id) !== String(req.user.id)) {
      return res.status(403).json({
        message: "You can only manage lessons in your own courses",
      });
    }

    return next();
  } catch (error) {
    if (isClientError(error)) {
      return res.status(error.statusCode).json({ message: error.message });
    }

    console.error("Lesson ownership check error:", error);
    return res.status(500).json({ message: "Failed to verify lesson access" });
  }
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
    const statusCode = isClientError(error) ? error.statusCode : 500;
    res.status(statusCode).json({
      message: isClientError(error)
        ? error.message
        : "Could not load courses for this account. Please try again.",
    });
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
async function getPublishedLessonsByChapter(req, res) {
  try {
    const { chapterId } = req.params;

    const lessons =
      await courseModel.findPublishedLessonsByChapterId(chapterId);

    return res.status(200).json({
      data: lessons,
    });
  } catch (error) {
    console.error(
      "Failed to fetch published lessons:",
      error
    );

    return res.status(500).json({
      message: "Failed to fetch published lessons",
    });
  }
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
      req.user,
    );

    return res.json({
      message: "Lesson content fetched successfully",
      data: lesson,
    });
  } catch (error) {
    const statusCode = isClientError(error) ? error.statusCode : 500;
    return res.status(statusCode).json({
      message: isClientError(error)
        ? error.message
        : "Could not load lesson content. Please try again.",
    });
  }
}

// PUBLISH
// PUBLISH COURSE
async function publishCourse(req, res) {
  try {
    const courseId = req.params.courseId;
    const instructorId = req.user.id;
    const { status } = req.body;

    if (!["published", "draft"].includes(status)) {
      return res.status(400).json({
        message: "Invalid status. Use 'published' or 'draft'",
      });
    }

    const result = await pool.query(
      `
      UPDATE courses
      SET status = $1,
          updated_at = NOW()
      WHERE id = $2
        AND instructor_id = $3
        AND status != $1
      RETURNING *
      `,
      [status, courseId, instructorId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        message: "Course not found or status cannot be changed",
      });
    }

    return res.status(200).json({
      message:
        status === "published"
          ? "Course published successfully"
          : "Course unpublished successfully",
      data: result.rows[0],
    });

  } catch (error) {
    console.error("Update course status error:", error);

    return res.status(500).json({
      message: "Failed to update course status",
    });
  }
}

// PUBLISH LESSON
async function publishLesson(req, res) {
  try {
    const lessonId = req.params.lessonId;
    const instructorId = req.user.id;
    const { status } = req.body;

    if (!["published", "draft"].includes(status)) {
      return res.status(400).json({
        message: "Invalid status. Use 'published' or 'draft'",
      });
    }

    const result = await pool.query(
      `
      UPDATE lessons l
      SET status = $1,
          updated_at = NOW()
      FROM chapters ch
      JOIN courses c ON c.id = ch.course_id
      WHERE l.id = $2
        AND l.chapter_id = ch.id
        AND c.instructor_id = $3
        AND l.status != $1
      RETURNING l.*
      `,
      [status, lessonId, instructorId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        message: "Lesson not found or status cannot be changed",
      });
    }

    return res.status(200).json({
      message:
        status === "published"
          ? "Lesson published successfully"
          : "Lesson unpublished successfully",
      data: result.rows[0],
    });

  } catch (error) {
    console.error("Update lesson status error:", error);

    return res.status(500).json({
      message: "Failed to update lesson status",
    });
  }
}

// admin hide or unhide course
async function updateCourseModerationStatus(req, res) {
  try {
    const courseId = req.params.courseId;
    const { status } = req.body;

    if (!["published", "hidden"].includes(status)) {
      return res.status(400).json({
        message: "Invalid moderation status. Use 'published' or 'hidden'",
      });
    }

    const result = await pool.query(
      `
      UPDATE courses
      SET status = $1,
          updated_at = NOW()
      WHERE id = $2
        AND status IN ('published', 'hidden')
      RETURNING *
      `,
      [status, courseId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        message: "Course not found or status cannot be changed",
      });
    }

    return res.status(200).json({
      message:
        status === "hidden"
          ? "Course hidden successfully"
          : "Course published successfully",
      data: result.rows[0],
    });
  } catch (error) {
    console.error("Update course moderation status error:", error);

    return res.status(500).json({
      message: "Failed to update course moderation status",
    });
  }
}

// POST MATERIAL AND VIDEO
// POST: Add video to a lesson
async function createLessonVideo(req, res) {
  try {
    if (!req.file) {
      return res.status(400).json({
        message: "Video file is required",
      });
    }

    const video = await courseService.createLessonVideo(
      req.params.lessonId,
      req.body.duration_seconds,
      req.file,
      req.user,
    );

    return res.status(201).json({
      message: "Lesson video created successfully",
      data: video,
    });
  } catch (error) {
    if (req.file?.path) {
      await fs.unlink(req.file.path).catch((cleanupError) => {
        console.error("Failed to remove rejected video upload:", cleanupError);
      });
    }
    if (isClientError(error)) {
      return res.status(error.statusCode).json({ message: error.message });
    }

    console.error("Create lesson video error:", error);
    return res.status(500).json({
      message: "Failed to create lesson video",
    });
  }
}

async function updateLessonVideo(req, res) {
  try {
    if (!req.file) {
      return res.status(400).json({ message: "Video file is required" });
    }

    const video = await courseService.updateLessonVideo(
      req.params.lessonId,
      req.body.duration_seconds,
      req.file,
      req.user,
    );

    return res.status(200).json({
      message: "Lesson video updated successfully",
      data: video,
    });
  } catch (error) {
    if (req.file?.path) {
      await fs.unlink(req.file.path).catch((cleanupError) => {
        console.error("Failed to remove rejected video upload:", cleanupError);
      });
    }
    if (isClientError(error)) {
      return res.status(error.statusCode).json({ message: error.message });
    }

    console.error("Update lesson video error:", error);
    return res.status(500).json({ message: "Failed to update lesson video" });
  }
}

async function updateLessonMaterial(req, res) {
  try {
    if (!req.file) {
      return res.status(400).json({ message: "Material file is required" });
    }

    const material = await courseService.updateLessonMaterial(
      req.params.lessonId,
      req.params.materialId,
      req.file,
      req.user,
    );

    return res.status(200).json({
      message: "Lesson material updated successfully",
      data: material,
    });
  } catch (error) {
    if (req.file?.path) {
      await fs.unlink(req.file.path).catch((cleanupError) => {
        console.error("Failed to remove rejected material upload:", cleanupError);
      });
    }
    if (isClientError(error)) {
      return res.status(error.statusCode).json({ message: error.message });
    }

    console.error("Update lesson material error:", error);
    return res.status(500).json({ message: "Failed to update lesson material" });
  }
}

async function updateLessonMaterialDetails(req, res) {
  const material = await courseService.updateLessonMaterialDetails(
    req.params.lessonId,
    req.params.materialId,
    req.body,
    req.user,
  );
  return res.status(200).json({
    message: "Lesson link updated successfully",
    data: material,
  });
}

async function deleteLessonMaterial(req, res) {
  const material = await courseService.deleteLessonMaterial(
    req.params.lessonId,
    req.params.materialId,
    req.user,
  );
  return res.status(200).json({
    message: "Lesson material deleted successfully",
    data: material,
  });
}

async function updateLessonMaterialPosition(req, res) {
  const material = await courseService.updateLessonMaterialPosition(
    req.params.lessonId,
    req.params.materialId,
    req.body,
    req.user,
  );
  return res.status(200).json({
    message: "Lesson material reordered successfully",
    data: material,
  });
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
  authorizeLessonOwner,
  getMaterials,
  getMaterial,
  getChaptersByCourseId,
  searchCourses,
  createCourse,
  updateCourse,
  createChapter,
  createLesson,
  updateLesson,
  updateChapterPosition,
  updateLessonPosition,
  createMaterial,
  getLessonContent,
  publishCourse,
  publishLesson,
  createLessonVideo,
  updateLessonVideo,
  updateLessonMaterial,
  updateLessonMaterialDetails,
  deleteLessonMaterial,
  updateLessonMaterialPosition,
  createLessonMaterial,
  updateCourseModerationStatus,
  getPublishedLessonsByChapter,

};
