const pool = require("../../db");

// Escape special characters used in SQL LIKE patterns.
function escapeLike(text) {
  return text.replace(/[\\%_]/g, "\\$&");
}

// Shared filters for published-course search and its count query.
const FROM_AND_FILTERS = `
  FROM courses
  JOIN categories ON categories.id = courses.category_id
  JOIN accounts ON accounts.id = courses.instructor_id
  LEFT JOIN course_skills AS selected_skill
    ON selected_skill.course_id = courses.id
    AND selected_skill.skill_id = (
      SELECT id FROM skills WHERE code = $3::text
    )
  WHERE courses.status = 'published'
    AND (
      $1::text = ''
      OR courses.title ILIKE $2
      OR courses.description ILIKE $2
      OR categories.name ILIKE $2
    )
    AND ($3::text IS NULL OR selected_skill.skill_id IS NOT NULL)
    AND ($4::numeric IS NULL OR selected_skill.initial_band >= $4)
    AND ($5::numeric IS NULL OR selected_skill.initial_band <= $5)
`;

// GET: Search and paginate published courses.
async function searchPublishedCourses({
  searchTerm = "",
  skill = null,
  minBand = null,
  maxBand = null,
  page = 1,
  limit = 10,
}) {
  const pattern = `%${escapeLike(searchTerm)}%`;
  const offset = (page - 1) * limit;
  const filterParams = [searchTerm, pattern, skill, minBand, maxBand];

  const [coursesResult, countResult] = await Promise.all([
    pool.query(
      `
        SELECT
          courses.id,
          courses.title,
          courses.slug,
          courses.description,
          courses.thumbnail_url,
          courses.is_featured,
          categories.name AS category_name,
          accounts.full_name AS instructor_name,
          selected_skill.initial_band::float8 AS band,
          (
            SELECT COUNT(*)::int
            FROM chapters
            JOIN lessons ON lessons.chapter_id = chapters.id
            WHERE chapters.course_id = courses.id
          ) AS lesson_count,
          COALESCE(
            (
              SELECT json_agg(
                json_build_object(
                  'name', skills.name,
                  'code', skills.code,
                  'band', course_skills.initial_band
                )
                ORDER BY skills.name
              )
              FROM course_skills
              JOIN skills ON skills.id = course_skills.skill_id
              WHERE course_skills.course_id = courses.id
            ),
            '[]'::json
          ) AS course_skills
        ${FROM_AND_FILTERS}
        ORDER BY
          courses.is_featured DESC,
          courses.published_at DESC NULLS LAST,
          courses.id
        LIMIT $6
        OFFSET $7
      `,
      [...filterParams, limit, offset],
    ),

    pool.query(`SELECT COUNT(*) AS total ${FROM_AND_FILTERS}`, filterParams),
  ]);

  return {
    courses: coursesResult.rows,
    total: Number(countResult.rows[0].total),
  };
}

// Shared: Find a category by ID.
async function findCategoryById(id) {
  const result = await pool.query("SELECT id FROM categories WHERE id = $1", [
    id,
  ]);

  return result.rows[0];
}

// Shared: Find a course by ID.
// Includes category and instructor information for the course detail page.
async function findCourseById(id) {
  const sql = `
    SELECT
      courses.*,
      categories.name AS category_name,
      categories.slug AS category_slug,
      accounts.full_name AS instructor_name
    FROM courses
    JOIN categories ON categories.id = courses.category_id
    LEFT JOIN accounts ON accounts.id = courses.instructor_id
    WHERE courses.id = $1
  `;

  const result = await pool.query(sql, [id]);
  return result.rows[0];
}

// PATCH: Update editable course details for the owning instructor.
async function updateCourse(data, courseId, instructorId) {
  const fields = Object.keys(data);
  const assignments = fields.map(
    (field, index) => `${field} = $${index + 1}`,
  );
  const values = fields.map((field) => data[field]);
  values.push(courseId, instructorId);

  const result = await pool.query(
    `UPDATE courses
     SET ${assignments.join(", ")}, updated_at = NOW()
     WHERE id = $${values.length - 1}
       AND instructor_id = $${values.length}
     RETURNING *`,
    values,
  );

  return result.rows[0];
}

// Shared: Find a course through a chapter ID.
// Useful for authorization and chapter-related operations.
async function findCourseByChapterId(id) {
  const sql = `
    SELECT courses.id, courses.instructor_id, courses.status
    FROM courses
    JOIN chapters ON chapters.course_id = courses.id
    WHERE chapters.id = $1
  `;

  const result = await pool.query(sql, [id]);
  return result.rows[0];
}

// Shared: Find a course through a lesson ID.
async function findCourseByLessonId(id) {
  const sql = `
    SELECT courses.id, courses.instructor_id, courses.status
    FROM courses
    JOIN chapters ON chapters.course_id = courses.id
    JOIN lessons ON lessons.chapter_id = chapters.id
    WHERE lessons.id = $1
  `;

  const result = await pool.query(sql, [id]);
  return result.rows[0];
}

// POST: Create a course.
async function createCourse(data, instructorId) {
   console.log("CREATE COURSE DATA:", JSON.stringify(data, null, 2));
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    // =====================================================
    // 1. Generate slug from course title
    // =====================================================

    const slug = data.title
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9\s-]/g, "")
      .replace(/\s+/g, "-")
      .replace(/-+/g, "-");

    // =====================================================
    // 2. Create course
    // =====================================================

    const courseSql = `
      INSERT INTO courses (
        instructor_id,
        category_id,
        title,
        slug,
        description,
        prerequisite_text,
        thumbnail_url,
        status,
        is_featured,
        created_at,
        updated_at
      )
      VALUES (
        $1,
        $2,
        $3,
        $4,
        $5,
        $6,
        $7,
        'draft',
        FALSE,
        NOW(),
        NOW()
      )
      RETURNING *
    `;

    const courseValues = [
      instructorId,
      data.category_id,
      data.title,
      slug,
      data.description,
      data.prerequisite_text || null,
      data.thumbnail_url || null,
    ];

    const courseResult = await client.query(
      courseSql,
      courseValues
    );

    const course = courseResult.rows[0];

    // Arrays to store the inserted skills
    const prerequisites = [];
    const outputSkills = [];

    // =====================================================
    // 3. Insert prerequisite skills
    // =====================================================

    if (Array.isArray(data.prerequisite_skills)) {
      for (const item of data.prerequisite_skills) {

        const skillResult = await client.query(
          `
          SELECT id
          FROM skills
          WHERE LOWER(name) = LOWER($1)
          `,
          [item.skill]
        );

        if (skillResult.rows.length === 0) {
          throw new Error(
            `Skill not found: ${item.skill}`
          );
        }

        const skillId = skillResult.rows[0].id;

        const prerequisiteResult = await client.query(
          `
          INSERT INTO course_prerequisites (
            course_id,
            skill_id,
            minimum_band
          )
          VALUES ($1, $2, $3)
          RETURNING *
          `,
          [
            course.id,
            skillId,
            Number(item.band),
          ]
        );

        // Store inserted row
        prerequisites.push(
          prerequisiteResult.rows[0]
        );
      }
    }

    // =====================================================
    // 4. Insert expected output skills
    // =====================================================

    if (Array.isArray(data.expected_output_skills)) {

      const outputSkillsData =
        data.expected_output_skills;

      const weight =
        outputSkillsData.length > 0
          ? 1 / outputSkillsData.length
          : 0;

      for (const item of outputSkillsData) {

        const skillResult = await client.query(
          `
          SELECT id
          FROM skills
          WHERE LOWER(name) = LOWER($1)
          `,
          [item.skill]
        );

        if (skillResult.rows.length === 0) {
          throw new Error(
            `Skill not found: ${item.skill}`
          );
        }

        const skillId =
          skillResult.rows[0].id;

        const outputSkillResult =
          await client.query(
            `
            INSERT INTO course_skills (
              course_id,
              skill_id,
              initial_band,
              current_difficulty_rating,
              weight,
              updated_at
            )
            VALUES ($1, $2, $3, $4, $5, NOW())
            RETURNING *
            `,
            [
              course.id,
              skillId,
              Number(item.band),

              // Initial internal difficulty.
              // Can be calculated by the
              // recommendation algorithm later.
              0,

              weight,
            ]
          );

        // Store inserted row
        outputSkills.push(
          outputSkillResult.rows[0]
        );
      }
    }

    // =====================================================
    // 5. Finish transaction
    // =====================================================

    await client.query("COMMIT");

    // Return course + its related skills
    return {
      ...course,
      prerequisite_skills: prerequisites,
      expected_output_skills: outputSkills,
    };

  } catch (error) {
    await client.query("ROLLBACK");

    throw error;

  } finally {
    client.release();
  }
}


// POST: Create a chapter.
async function createChapter(data) {
  let position = data.position;
  if (position === undefined) {
    const positionResult = await pool.query(
      `
        SELECT COALESCE(MAX(position), 0) + 1 AS position
        FROM chapters
        WHERE course_id = $1
      `,
      [data.course_id],
    );
    position = positionResult.rows[0].position;
  }

  const sql = `
    INSERT INTO chapters (course_id, title, position)
    VALUES ($1, $2, $3)
    RETURNING *
  `;

  const values = [data.course_id, data.title, position];

  const result = await pool.query(sql, values);
  return result.rows[0];
}

// helper function for creating new lesson
async function getNextLessonPosition(chapterId) {
  const sql = `
    SELECT COALESCE(MAX(position), 0) + 1 AS next_position
    FROM lessons
    WHERE chapter_id = $1
  `;

  const result = await pool.query(sql, [chapterId]);

  return result.rows[0].next_position;
}

// POST: Create a lesson.
async function createLesson(data) {
  const position = await getNextLessonPosition(data.chapter_id);

  const sql = `
    INSERT INTO lessons (
      chapter_id,
      title,
      lesson_content,
      position,
      is_required,
      required_watch_percentage,
      status,
      created_at,
      updated_at
    )
    VALUES ($1, $2, $3, $4, $5, $6, 'draft', NOW(), NOW())
    RETURNING *
  `;

  const values = [
    data.chapter_id,
    data.title,
    data.lesson_content,
    position,
    data.is_required,
    data.required_watch_percentage,
  ];

  const result = await pool.query(sql, values);

  return result.rows[0];
}

async function createLessonVideo(data, lessonId, instructorId) {
  const result = await pool.query(
    `INSERT INTO videos (lesson_id, video_url, duration_seconds, created_at)
     SELECT $1, $2, $3, NOW()
     WHERE EXISTS (
       SELECT 1
       FROM lessons
       JOIN chapters ON chapters.id = lessons.chapter_id
       JOIN courses ON courses.id = chapters.course_id
       WHERE lessons.id = $1 AND courses.instructor_id = $4
     )
     RETURNING *`,
    [lessonId, data.video_url, data.duration_seconds, instructorId],
  );

  return result.rows[0];
}

async function updateLessonVideo(data, lessonId, instructorId) {
  const result = await pool.query(
    `INSERT INTO videos (lesson_id, video_url, duration_seconds, created_at)
     SELECT $1, $2, $3, NOW()
     WHERE EXISTS (
       SELECT 1
       FROM lessons
       JOIN chapters ON chapters.id = lessons.chapter_id
       JOIN courses ON courses.id = chapters.course_id
       WHERE lessons.id = $1 AND courses.instructor_id = $4
     )
     ON CONFLICT (lesson_id)
     DO UPDATE SET
       video_url = EXCLUDED.video_url,
       duration_seconds = EXCLUDED.duration_seconds
     RETURNING *`,
    [lessonId, data.video_url, data.duration_seconds, instructorId],
  );

  return result.rows[0];
}

async function updateLessonMaterial(
  lessonId,
  materialId,
  file,
  instructorId,
) {
  const result = await pool.query(
    `UPDATE lesson_materials
     SET title = $3,
         material_type = 'file',
         resource_url = $4,
         text_content = NULL,
         mime_type = $5,
         duration_seconds = NULL
     WHERE id = $1
       AND lesson_id = $2
       AND EXISTS (
         SELECT 1
         FROM lessons
         JOIN chapters ON chapters.id = lessons.chapter_id
         JOIN courses ON courses.id = chapters.course_id
         WHERE lessons.id = $2 AND courses.instructor_id = $6
       )
     RETURNING *`,
    [
      materialId,
      lessonId,
      file.originalname,
      `uploads/materials/${file.filename}`,
      file.mimetype,
      instructorId,
    ],
  );

  return result.rows[0];
}

// PATCH: Update lesson details only when the caller owns the parent course.
async function updateLesson(data, lessonId, instructorId) {
  const fields = Object.keys(data);
  const assignments = fields.map(
    (field, index) => `${field} = $${index + 1}`,
  );
  const values = fields.map((field) => data[field]);
  values.push(lessonId, instructorId);

  const result = await pool.query(
    `UPDATE lessons
     SET ${assignments.join(", ")}, updated_at = NOW()
     FROM chapters
     JOIN courses ON courses.id = chapters.course_id
     WHERE lessons.id = $${values.length - 1}
       AND lessons.chapter_id = chapters.id
       AND courses.instructor_id = $${values.length}
     RETURNING lessons.*`,
    values,
  );

  return result.rows[0];
}

async function reorderItems(
  client,
  table,
  parentColumn,
  parentId,
  itemId,
  position,
) {
  const result = await client.query(
    `SELECT id, position
     FROM ${table}
     WHERE ${parentColumn} = $1
     ORDER BY position, id
     FOR UPDATE`,
    [parentId],
  );
  const items = result.rows;
  const currentIndex = items.findIndex(
    (item) => String(item.id) === String(itemId),
  );

  if (currentIndex === -1) {
    return null;
  }
  if (position > items.length) {
    const error = new Error(`position must be between 1 and ${items.length}`);
    error.statusCode = 400;
    throw error;
  }

  const [movedItem] = items.splice(currentIndex, 1);
  items.splice(position - 1, 0, movedItem);

  // Move through negative positions first to avoid collisions on the unique index.
  await client.query(
    `UPDATE ${table}
     SET position = -position
     WHERE ${parentColumn} = $1`,
    [parentId],
  );

  for (const [index, item] of items.entries()) {
    await client.query(
      `UPDATE ${table}
       SET position = $1
       WHERE id = $2 AND ${parentColumn} = $3`,
      [index + 1, item.id, parentId],
    );
  }

  const updated = await client.query(
    `SELECT * FROM ${table} WHERE id = $1 AND ${parentColumn} = $2`,
    [itemId, parentId],
  );
  return updated.rows[0] ?? null;
}

async function reorderChapterPosition(chapterId, courseId, position) {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");
    await client.query("SELECT id FROM courses WHERE id = $1 FOR UPDATE", [
      courseId,
    ]);
    const chapter = await reorderItems(
      client,
      "chapters",
      "course_id",
      courseId,
      chapterId,
      position,
    );
    if (!chapter) {
      await client.query("ROLLBACK");
      return null;
    }
    await client.query("COMMIT");
    return chapter;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

async function reorderLessonPosition(lessonId, chapterId, position) {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");
    await client.query("SELECT id FROM chapters WHERE id = $1 FOR UPDATE", [
      chapterId,
    ]);
    const lesson = await reorderItems(
      client,
      "lessons",
      "chapter_id",
      chapterId,
      lessonId,
      position,
    );
    if (!lesson) {
      await client.query("ROLLBACK");
      return null;
    }
    await client.query("COMMIT");
    return lesson;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

async function updateLessonMaterialDetails(
  lessonId,
  materialId,
  data,
  instructorId,
) {
  const result = await pool.query(
    `UPDATE lesson_materials
     SET title = $3,
         resource_url = $4,
         text_content = $5
     WHERE id = $1
       AND lesson_id = $2
       AND material_type = 'text'
       AND EXISTS (
         SELECT 1
         FROM lessons
         JOIN chapters ON chapters.id = lessons.chapter_id
         JOIN courses ON courses.id = chapters.course_id
         WHERE lessons.id = $2 AND courses.instructor_id = $6
       )
     RETURNING *`,
    [materialId, lessonId, data.title, data.resource_url, data.text_content, instructorId],
  );
  return result.rows[0];
}

async function deleteLessonMaterial(lessonId, materialId, instructorId) {
  const result = await pool.query(
    `DELETE FROM lesson_materials
     WHERE id = $1
       AND lesson_id = $2
       AND EXISTS (
         SELECT 1
         FROM lessons
         JOIN chapters ON chapters.id = lessons.chapter_id
         JOIN courses ON courses.id = chapters.course_id
         WHERE lessons.id = $2 AND courses.instructor_id = $3
       )
     RETURNING *`,
    [materialId, lessonId, instructorId],
  );
  return result.rows[0];
}

async function reorderLessonMaterialPosition(
  lessonId,
  materialId,
  position,
  instructorId,
) {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");
    const lesson = await client.query(
      `SELECT lessons.id
       FROM lessons
       JOIN chapters ON chapters.id = lessons.chapter_id
       JOIN courses ON courses.id = chapters.course_id
       WHERE lessons.id = $1 AND courses.instructor_id = $2
       FOR UPDATE OF lessons`,
      [lessonId, instructorId],
    );
    if (!lesson.rows[0]) {
      await client.query("ROLLBACK");
      return null;
    }

    const material = await reorderItems(
      client,
      "lesson_materials",
      "lesson_id",
      lessonId,
      materialId,
      position,
    );
    if (!material) {
      await client.query("ROLLBACK");
      return null;
    }

    await client.query("COMMIT");
    return material;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

// POST: Create a lesson material.
async function createMaterial(data) {
  const sql = `
    INSERT INTO lesson_materials (
      lesson_id,
      title,
      material_type,
      resource_url,
      text_content,
      mime_type,
      duration_seconds,
      is_required,
      position
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
    RETURNING *
  `;

  const values = [
    data.lesson_id,
    data.title,
    data.material_type,
    data.resource_url,
    data.text_content,
    data.mime_type,
    data.duration_seconds,
    data.is_required,
    data.position,
  ];

  const result = await pool.query(sql, values);
  return result.rows[0];
}

// GET: Find courses a learner has enrolled in.
async function findCoursesByUserId(userId) {
  const sql = `
    SELECT
      courses.*,
      enrollments.status AS enrollment_status,
      enrollments.enrolled_at,
      enrollments.last_accessed_at,
      enrollments.withdrawn_at,
      enrollments.completed_at,
      (
        SELECT COUNT(*)::int
        FROM chapters
        JOIN lessons ON lessons.chapter_id = chapters.id
        WHERE chapters.course_id = courses.id
      ) AS lesson_count,
      (
        SELECT COUNT(*)::int
        FROM lesson_progress
        WHERE lesson_progress.enrollment_id = enrollments.id
          AND lesson_progress.status = 'completed'
      ) AS completed_lessons,
      (
        SELECT lessons.title
        FROM chapters
        JOIN lessons ON lessons.chapter_id = chapters.id
        LEFT JOIN lesson_progress
          ON lesson_progress.lesson_id = lessons.id
          AND lesson_progress.enrollment_id = enrollments.id
        WHERE chapters.course_id = courses.id
          AND COALESCE(lesson_progress.status, '') <> 'completed'
        ORDER BY chapters.position, lessons.position
        LIMIT 1
      ) AS next_lesson_title
    FROM enrollments
    JOIN courses ON courses.id = enrollments.course_id
    WHERE enrollments.learner_id = $1
    ORDER BY enrollments.enrolled_at DESC, courses.id
  `;

  const result = await pool.query(sql, [userId]);
  return result.rows;
}

// GET: Find chapters belonging to a course.
async function findChaptersByCourseId(courseId) {
  const sql = `
    SELECT *
    FROM chapters
    WHERE course_id = $1
    ORDER BY position, id
  `;

  const result = await pool.query(sql, [courseId]);
  return result.rows;
}

// GET: Find a chapter by ID, including its course information.
async function findChapterById(id) {
  const sql = `
    SELECT
      chapters.*,
      courses.id AS course_id,
      courses.title AS course_title
    FROM chapters
    JOIN courses ON courses.id = chapters.course_id
    WHERE chapters.id = $1
  `;

  const result = await pool.query(sql, [id]);
  return result.rows[0];
}

// GET: Find lessons belonging to a chapter.
async function findLessonsByChapterId(chapterId) {
  const sql = `
    SELECT
      lessons.*,
      courses.thumbnail_url AS thumbnail_url
    FROM lessons
    JOIN chapters ON chapters.id = lessons.chapter_id
    JOIN courses ON courses.id = chapters.course_id
    WHERE lessons.chapter_id = $1
    ORDER BY lessons.position, lessons.id
  `;

  const result = await pool.query(sql, [chapterId]);
  return result.rows;
}

// GET published lesson by chapter id
async function findPublishedLessonsByChapterId(chapterId) {
  const sql = `
    SELECT
      lessons.*,
      courses.thumbnail_url AS thumbnail_url
    FROM lessons
    JOIN chapters ON chapters.id = lessons.chapter_id
    JOIN courses ON courses.id = chapters.course_id
    WHERE lessons.chapter_id = $1
      AND lessons.status = 'published'
      AND courses.status = 'published'
    ORDER BY lessons.position, lessons.id
  `;

  const result = await pool.query(sql, [chapterId]);
  return result.rows;
}

// GET: Find a lesson by ID, including its chapter and course information.

async function findLessonById(id) {
  const sql = `
    SELECT
      lessons.*,
      chapters.id AS chapter_id,
      chapters.title AS chapter_title,
      courses.id AS course_id,
      courses.title AS course_title,
      courses.instructor_id AS instructor_id,
      courses.thumbnail_url AS thumbnail_url
    FROM lessons
    JOIN chapters ON chapters.id = lessons.chapter_id
    JOIN courses ON courses.id = chapters.course_id
    WHERE lessons.id = $1
  `;

  const result = await pool.query(sql, [id]);
  return result.rows[0];
}

// GET: Find materials belonging to a lesson.
async function findMaterialsByLessonId(lessonId) {
  const sql = `
    SELECT *
    FROM lesson_materials
    WHERE lesson_id = $1
    ORDER BY position, id
  `;

  const result = await pool.query(sql, [lessonId]);
  return result.rows;
}

// GET: Find a material by ID, including its lesson, chapter and course.
async function findMaterialById(id) {
  const sql = `
    SELECT
      lesson_materials.*,
      lessons.id AS lesson_id,
      lessons.title AS lesson_title,
      chapters.id AS chapter_id,
      chapters.title AS chapter_title,
      courses.id AS course_id,
      courses.title AS course_title
    FROM lesson_materials
    JOIN lessons ON lessons.id = lesson_materials.lesson_id
    JOIN chapters ON chapters.id = lessons.chapter_id
    JOIN courses ON courses.id = chapters.course_id
    WHERE lesson_materials.id = $1
  `;

  const result = await pool.query(sql, [id]);
  return result.rows[0];
}

// GET: Find the video belonging to a lesson.
async function findVideoByLessonId(lessonId) {
  const result = await pool.query(
    `SELECT id, lesson_id, video_url, duration_seconds
     FROM videos
     WHERE lesson_id = $1`,
    [lessonId],
  );

  return result.rows[0] ?? null;
}
// GET: Find a lesson that belongs to a specific course.
// GET: Find a lesson belonging to a specific course.
async function findLessonByIdAndCourseId(lessonId, courseId) {
  const result = await pool.query(
    `SELECT
       lessons.*,
       chapters.id AS chapter_id,
       chapters.title AS chapter_title,
       courses.id AS course_id,
       courses.title AS course_title,
       courses.instructor_id AS instructor_id,
       courses.status AS course_status,
       courses.thumbnail_url AS thumbnail_url
     FROM lessons
     JOIN chapters ON chapters.id = lessons.chapter_id
     JOIN courses ON courses.id = chapters.course_id
     WHERE lessons.id = $1
       AND courses.id = $2`,
    [lessonId, courseId],
  );

  return result.rows[0] ?? null;
}
// GET: Find published writing assignments and their prompts.
async function findWritingAssignmentsByLessonId(lessonId) {
  const result = await pool.query(
    `SELECT
       a.id AS assessment_id,
       a.title AS assessment_title,
       a.response_mode,
       a.due_at,
       a.grading_rubric,
       q.id AS question_id,
       q.question_type,
       q.prompt,
       aq.max_points,
       aq.is_required
     FROM assessments a
     JOIN assessment_questions aq
       ON aq.assessment_id = a.id
     JOIN questions q
       ON q.id = aq.question_id
     WHERE a.lesson_id = $1
       AND a.purpose = 'assignment'
       AND a.status = 'published'
       AND q.status = 'active'
       AND q.question_type = 'essay'
     ORDER BY a.id, q.id`,
    [lessonId],
  );

  return result.rows;
}
async function findEnrolledLearners(courseId) {
  const sql = `
    SELECT learner_id AS id
    FROM enrollments
    WHERE course_id = $1
      AND status IN ('active')
  `;

  const result = await pool.query(sql, [courseId]);

  return result.rows;
}


module.exports = {
  // Search and course lookups
  searchPublishedCourses,
  findCategoryById,
  findCourseById,
  updateCourse,
  findCourseByChapterId,
  findCourseByLessonId,

  // Course creation
  createCourse,
  createChapter,
  createLesson,
  createLessonVideo,
  updateLessonVideo,
  updateLesson,
  reorderChapterPosition,
  reorderLessonPosition,
  updateLessonMaterial,
  updateLessonMaterialDetails,
  deleteLessonMaterial,
  reorderLessonMaterialPosition,
  createMaterial,

  // Enrollment queries
  findCoursesByUserId,

  // Chapter queries
  findChaptersByCourseId,
  findChapterById,

  // Lesson queries
  findLessonsByChapterId,
  findLessonById,
  findLessonByIdAndCourseId,
  // published chapter
  findPublishedLessonsByChapterId,

  // Material queries
  findMaterialsByLessonId,
  findMaterialById,

  //Video
  findVideoByLessonId,
  //Assignment
  findWritingAssignmentsByLessonId,

  // find enrolled learner for notification
  findEnrolledLearners,
};
