const pool = require("../../db");
const { createError, assertCourseOwner } = require("../../utils/courseUltils");
const {
  positiveId,
  MIN_OPTION_COUNT,
  MAX_OPTION_COUNT,
  validateAssessmentInput,
  validateAnswers
} = require("./quizAttemptValidation");
const { gradeAttempt } = require("./quizAttemptRules");

async function withTransaction(callback) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await callback(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch (rollbackError) {
      console.error("Failed to roll back assessment transaction:", rollbackError.message);
    }
    throw error;
  } finally {
    client.release();
  }
}

function readJson(value) {
  return typeof value === "string" ? JSON.parse(value) : value;
}

async function getAuthoringData(instructorId) {
  const coursesResult = await pool.query(
    `SELECT id, title
     FROM courses
     WHERE instructor_id = $1
     ORDER BY title, id`,
    [instructorId]
  );
  const lessonsResult = await pool.query(
    `SELECT lessons.id, lessons.title, chapters.course_id
     FROM lessons
     JOIN chapters ON chapters.id = lessons.chapter_id
     JOIN courses ON courses.id = chapters.course_id
     WHERE courses.instructor_id = $1
     ORDER BY chapters.position, lessons.position, lessons.id`,
    [instructorId]
  );
  const skillsResult = await pool.query(
    `SELECT lesson_skills.lesson_id, skills.id, skills.name
     FROM lesson_skills
     JOIN skills ON skills.id = lesson_skills.skill_id
     JOIN lessons ON lessons.id = lesson_skills.lesson_id
     JOIN chapters ON chapters.id = lessons.chapter_id
     JOIN courses ON courses.id = chapters.course_id
     WHERE courses.instructor_id = $1
     UNION
     SELECT lessons.id AS lesson_id, skills.id, skills.name
     FROM lessons
     JOIN chapters ON chapters.id = lessons.chapter_id
     JOIN courses ON courses.id = chapters.course_id
     JOIN course_skills ON course_skills.course_id = courses.id
     JOIN skills ON skills.id = course_skills.skill_id
     WHERE courses.instructor_id = $1
       AND NOT EXISTS (
         SELECT 1 FROM lesson_skills
         WHERE lesson_skills.lesson_id = lessons.id
       )
     ORDER BY lesson_id, name`,
    [instructorId]
  );

  const skillsByLesson = new Map();
  for (const skill of skillsResult.rows) {
    const lessonKey = String(skill.lesson_id);
    const skills = skillsByLesson.get(lessonKey) ?? [];
    skills.push({ id: String(skill.id), name: skill.name });
    skillsByLesson.set(lessonKey, skills);
  }

  const coursesById = new Map(
    coursesResult.rows.map((course) => [
      String(course.id),
      { id: String(course.id), title: course.title, lessons: [] }
    ])
  );

  for (const lesson of lessonsResult.rows) {
    const course = coursesById.get(String(lesson.course_id));
    if (course) {
      course.lessons.push({
        id: String(lesson.id),
        title: lesson.title,
        skills: skillsByLesson.get(String(lesson.id)) ?? []
      });
    }
  }

  return [...coursesById.values()];
}

// old -> this function check skill id which is not necessary
/* async function createAssessment(body, user) {
  const data = validateAssessmentInput(body);

  return withTransaction(async (client) => {
    const lessonResult = await client.query(
      `SELECT lessons.id, courses.id AS course_id,
              courses.instructor_id, courses.status
       FROM courses
       JOIN chapters ON chapters.course_id = courses.id
       JOIN lessons ON lessons.chapter_id = chapters.id
       WHERE courses.id = $1
         AND lessons.id = $2
       FOR SHARE OF courses, lessons`,
      [data.courseId, data.lessonId]
    );

    if (lessonResult.rowCount === 0) {
      throw createError(404, "Course lesson not found");
    }
    assertCourseOwner(lessonResult.rows[0], user);

    const validSkillsResult = await client.query(
      `SELECT skill_id
       FROM lesson_skills
       WHERE lesson_id = $1
       UNION
       SELECT course_skills.skill_id
       FROM course_skills
       WHERE course_id = $2
         AND NOT EXISTS (
           SELECT 1 FROM lesson_skills
           WHERE lesson_id = $1
         )`,
      [data.lessonId, data.courseId]
    );
    const validSkills = new Set(validSkillsResult.rows.map((row) => String(row.skill_id)));
    for (const question of data.questions) {
      if (!validSkills.has(question.skillId)) {
        throw createError(400, `Skill ${question.skillId} is not linked to the selected lesson or course`);
      }
    }

    const bankResult = await client.query(
      `INSERT INTO question_banks (owner_id, course_id, name, description, status, created_at)
       VALUES ($1, $2, $3, $4, 'active', NOW())
       RETURNING id`,
      [user.id, data.courseId, data.title.slice(0, 200), "Question bank generated for this lesson quiz"]
    );
    const bankId = bankResult.rows[0].id;
    const assessmentResult = await client.query(
      `INSERT INTO assessments (
         creator_id, course_id, lesson_id, title, purpose, response_mode,
         status, is_required, question_count, time_limit_seconds, max_attempts,
         passing_percent, created_at
       ) VALUES (
         $1, $2, $3, $4, 'lesson_quiz', 'quiz', 'published', TRUE, $5, $6, $7, $8, NOW()
       )
       RETURNING id, title, course_id, lesson_id, status, question_count,
                 time_limit_seconds, max_attempts, passing_percent`,
      [
        user.id,
        data.courseId,
        data.lessonId,
        data.title,
        data.questions.length,
        data.timeLimit,
        data.maxAttempts,
        data.passingPercent
      ]
    );
    const assessment = assessmentResult.rows[0];

    for (const question of data.questions) {
      const questionResult = await client.query(
        `INSERT INTO questions (
           question_bank_id, creator_id, skill_id, source_lesson_id, question_type,
           prompt, answer_key, difficulty_rating, status, created_at
         ) VALUES ($1, $2, $3, $4, 'single_choice', $5, '{}'::jsonb, 0, 'active', NOW())
         RETURNING id`,
        [bankId, user.id, question.skillId, data.lessonId, question.prompt]
      );
      const questionId = questionResult.rows[0].id;
      let correctOption = null;

      for (const [index, option] of question.options.entries()) {
        const optionResult = await client.query(
          `INSERT INTO question_options (question_id, option_text, is_correct, position)
           VALUES ($1, $2, $3, $4)
           RETURNING id`,
          [questionId, option.text, option.isCorrect, index + 1]
        );
        if (option.isCorrect) {
          correctOption = { id: String(optionResult.rows[0].id), text: option.text };
        }
      }

      await client.query(
        `UPDATE questions
         SET answer_key = $2::jsonb
         WHERE id = $1`,
        [questionId, JSON.stringify({ correct_option_id: correctOption.id, correct_option_text: correctOption.text })]
      );
      await client.query(
        `INSERT INTO assessment_questions (assessment_id, question_id, max_points, is_required)
         VALUES ($1, $2, 1, TRUE)`,
        [assessment.id, questionId]
      );
    }

    return assessment;
  });
}
 */

async function createAssessment(body, user) {
  const data = validateAssessmentInput(body);

  return withTransaction(async (client) => {
    // --------------------------------------------------
    // 1. Verify course + lesson + instructor ownership
    // --------------------------------------------------

    const lessonResult = await client.query(
      `SELECT lessons.id,
              courses.id AS course_id,
              courses.instructor_id,
              courses.status
       FROM courses
       JOIN chapters ON chapters.course_id = courses.id
       JOIN lessons ON lessons.chapter_id = chapters.id
       WHERE courses.id = $1
         AND lessons.id = $2
       FOR SHARE OF courses, lessons`,
      [data.courseId, data.lessonId]
    );

    if (lessonResult.rowCount === 0) {
      throw createError(404, "Course lesson not found");
    }

    assertCourseOwner(lessonResult.rows[0], user);

    // --------------------------------------------------
    // 2. Create question bank
    // --------------------------------------------------

    const bankDescription =
      data.purpose === "lesson_quiz"
        ? "Question bank generated for this lesson quiz"
        : "Question bank generated for this writing assignment";

    const bankResult = await client.query(
      `INSERT INTO question_banks (
         owner_id,
         course_id,
         name,
         description,
         status,
         created_at
       )
       VALUES ($1, $2, $3, $4, 'active', NOW())
       RETURNING id`,
      [
        user.id,
        data.courseId,
        data.title.slice(0, 200),
        bankDescription
      ]
    );

    const bankId = bankResult.rows[0].id;

    // --------------------------------------------------
    // 3. Create assessment
    // --------------------------------------------------

    const assessmentResult = await client.query(
      `INSERT INTO assessments (
         creator_id,
         course_id,
         lesson_id,
         title,
         purpose,
         is_final,
         response_mode,
         status,
         is_required,
         question_count,
         time_limit_seconds,
         max_attempts,
         passing_percent,
         due_at,
         created_at
       )
       VALUES (
         $1,
         $2,
         $3,
         $4,
         $5,
         $6,
         $7,
         'published',
         TRUE,
         $8,
         $9,
         $10,
         $11,
         $12,
         NOW()
       )
       RETURNING id,
                 title,
                 course_id,
                 lesson_id,
                 purpose,
                 is_final,
                 response_mode,
                 status,
                 question_count,
                 time_limit_seconds,
                 max_attempts,
                 passing_percent,
                 due_at`,
      [
        user.id,
        data.courseId,
        data.lessonId,
        data.title,
        data.purpose,
        data.isFinal,
        data.responseMode,
        data.questions.length,
        data.timeLimit,
        data.maxAttempts,
        data.passingPercent,
        data.dueAt
      ]
    );

    const assessment = assessmentResult.rows[0];

    // --------------------------------------------------
    // 4. Create questions
    // --------------------------------------------------

    for (const question of data.questions) {
      const questionType =
        data.purpose === "lesson_quiz"
          ? "single_choice"
          : "essay";

      const questionResult = await client.query(
        `INSERT INTO questions (
           question_bank_id,
           creator_id,
           skill_id,
           source_lesson_id,
           question_type,
           prompt,
           answer_key,
           difficulty_rating,
           status,
           created_at
         )
         VALUES (
           $1,
           $2,
           $3,
           $4,
           $5,
           $6,
           '{}'::jsonb,
           0,
           'active',
           NOW()
         )
         RETURNING id`,
        [
          bankId,
          user.id,
          question.skillId,
          data.lessonId,
          questionType,
          question.prompt
        ]
      );

      const questionId = questionResult.rows[0].id;

      // ==================================================
      // MCQ
      // ==================================================

      if (data.purpose === "lesson_quiz") {
        let correctOption = null;

        for (const [index, option] of question.options.entries()) {
          const optionResult = await client.query(
            `INSERT INTO question_options (
               question_id,
               option_text,
               is_correct,
               position
             )
             VALUES ($1, $2, $3, $4)
             RETURNING id`,
            [
              questionId,
              option.text,
              option.isCorrect,
              index + 1
            ]
          );

          if (option.isCorrect) {
            correctOption = {
              id: String(optionResult.rows[0].id),
              text: option.text
            };
          }
        }

        await client.query(
          `UPDATE questions
           SET answer_key = $2::jsonb
           WHERE id = $1`,
          [
            questionId,
            JSON.stringify({
              correct_option_id: correctOption.id,
              correct_option_text: correctOption.text,
              explanation: question.explanation
            })
          ]
        );
      }

      // ==================================================
      // Link question to assessment
      // ==================================================

      const maxPoints =
        data.purpose === "lesson_quiz"
          ? 1
          : 100;

      await client.query(
        `INSERT INTO assessment_questions (
           assessment_id,
           question_id,
           max_points,
           is_required
         )
         VALUES ($1, $2, $3, TRUE)`,
        [
          assessment.id,
          questionId,
          maxPoints
        ]
      );
    }

    return assessment;
  });
}


async function listAvailableAssessments(userId, role = "learner") {
  if (role === "instructor") {
    const result = await pool.query(
      `SELECT
         assessments.id,
         assessments.title,
         assessments.course_id,
         courses.title AS course_title,
         assessments.lesson_id,
         lessons.title AS lesson_title,
         assessments.purpose,
         assessments.response_mode,
         assessments.question_count,
         assessments.time_limit_seconds,
         assessments.max_attempts,
         assessments.passing_percent,
         assessments.opens_at,
         assessments.due_at,
         assessments.is_required,
         assessments.is_final,
         assessments.created_at
       FROM assessments
       JOIN courses ON courses.id = assessments.course_id
       JOIN lessons ON lessons.id = assessments.lesson_id
       WHERE assessments.status = 'published'
         AND (
           courses.instructor_id = $1
           OR (courses.status = 'published' AND lessons.status = 'published')
         )
         AND (assessments.opens_at IS NULL OR assessments.opens_at <= NOW())
         AND (assessments.due_at IS NULL OR assessments.due_at > NOW())
       ORDER BY courses.title, lessons.id, assessments.created_at DESC`,
      [userId],
    );

    return result.rows;
  }

  const result = await pool.query(
    `SELECT
       assessments.id,
       assessments.title,

       assessments.course_id,
       courses.title AS course_title,

       assessments.lesson_id,
       lessons.title AS lesson_title,

       assessments.purpose,
       assessments.response_mode,

       assessments.question_count,
       assessments.time_limit_seconds,
       assessments.max_attempts,
       assessments.passing_percent,

       assessments.opens_at,
       assessments.due_at,

       assessments.is_required,
       assessments.is_final,
       assessments.created_at

     FROM assessments

     JOIN courses
       ON courses.id = assessments.course_id

     JOIN lessons
       ON lessons.id = assessments.lesson_id

     JOIN enrollments
       ON enrollments.course_id = assessments.course_id
      AND enrollments.learner_id = $1
      AND enrollments.status = 'active'

     WHERE assessments.status = 'published'

       AND (
         assessments.opens_at IS NULL
         OR assessments.opens_at <= NOW()
       )

       AND (
         assessments.due_at IS NULL
         OR assessments.due_at > NOW()
       )

     ORDER BY
       courses.title,
       lessons.id,
       assessments.created_at DESC`,
    [userId]
  );

  return result.rows;
}

async function getAttemptQuestions(client, attemptId) {
  const result = await client.query(
    `SELECT attempt_questions.id, attempt_questions.position,
            attempt_questions.question_snapshot, attempt_answers.answer_payload
     FROM attempt_questions
     LEFT JOIN attempt_answers ON attempt_answers.attempt_question_id = attempt_questions.id
     WHERE attempt_questions.attempt_id = $1
     ORDER BY attempt_questions.position`,
    [attemptId]
  );

  return result.rows.map((row) => {
    const snapshot = readJson(row.question_snapshot);
    const answer = row.answer_payload ? readJson(row.answer_payload) : null;
    return {
  attempt_question_id: String(row.id),
  position: row.position,
  prompt: snapshot.prompt,
  question_type: snapshot.question_type,
  options: snapshot.options,
  selected_option_id: answer?.selected_option_id ?? null,
  text: answer?.text ?? null
};
  });
}

async function getAttemptForLearner(attemptId, learnerId) {
  const attemptResult = await pool.query(
    `SELECT assessment_attempts.id, assessment_attempts.assessment_id,
          assessment_attempts.attempt_number, assessment_attempts.status,
          assessment_attempts.started_at, assessment_attempts.expires_at,
          assessments.title
     FROM assessment_attempts
     JOIN assessments ON assessments.id = assessment_attempts.assessment_id
     WHERE assessment_attempts.id = $1 AND assessment_attempts.learner_id = $2`,
    [attemptId, learnerId]
  );
  if (attemptResult.rowCount === 0) {
    throw createError(404, "Assessment attempt not found");
  }

  const attempt = attemptResult.rows[0];
  if (attempt.status !== "in_progress") {
    throw createError(409, "This assessment attempt is no longer in progress");
  }

  const questions = await getAttemptQuestions(pool, attemptId);
  return { ...attempt, questions };
}

/* async function startAttempt(assessmentId, learnerId) {
  const id = positiveId(assessmentId, "assessmentId");

  const attempt = await withTransaction(async (client) => {
    const assessmentResult = await client.query(
      `SELECT id, course_id, lesson_id, assigned_learner_id, question_count,
              time_limit_seconds, max_attempts, passing_percent, opens_at, due_at,
              (opens_at IS NOT NULL AND opens_at > NOW()) AS not_open,
              (due_at IS NOT NULL AND due_at <= NOW()) AS is_due
       FROM assessments
       WHERE id = $1 AND status = 'published'
       FOR UPDATE`,
      [id]
    );
    if (assessmentResult.rowCount === 0) {
      throw createError(404, "Published assessment not found");
    }
    const assessment = assessmentResult.rows[0];

    if (assessment.not_open) {
      throw createError(409, "This assessment is not open yet");
    }
    if (assessment.is_due) {
      throw createError(409, "The assessment deadline has passed");
    }
    if (assessment.assigned_learner_id && String(assessment.assigned_learner_id) !== String(learnerId)) {
      throw createError(403, "This assessment is assigned to another learner");
    }

    const enrollmentResult = await client.query(
      `SELECT id
       FROM enrollments
       WHERE learner_id = $1 AND course_id = $2 AND status = 'active'
       FOR UPDATE`,
      [learnerId, assessment.course_id]
    );
    if (enrollmentResult.rowCount === 0) {
      throw createError(403, "An active course enrollment is required");
    }
    const enrollmentId = enrollmentResult.rows[0].id;

    const existingResult = await client.query(
      `SELECT id, (expires_at <= NOW()) AS is_expired
       FROM assessment_attempts
       WHERE assessment_id = $1 AND learner_id = $2 AND status = 'in_progress'
       ORDER BY attempt_number DESC
       LIMIT 1`,
      [id, learnerId]
    );
    if (existingResult.rowCount > 0 && !existingResult.rows[0].is_expired) {
      const attempt = await client.query(
        `SELECT assessment_attempts.id, assessment_attempts.assessment_id,
                assessment_attempts.attempt_number, assessment_attempts.status,
                assessment_attempts.started_at, assessment_attempts.expires_at,
                assessments.title
         FROM assessment_attempts
         JOIN assessments ON assessments.id = assessment_attempts.assessment_id
         WHERE assessment_attempts.id = $1
           AND assessment_attempts.learner_id = $2`,
        [existingResult.rows[0].id, learnerId]
      );
      return {
        ...attempt.rows[0],
        questions: await getAttemptQuestions(client, existingResult.rows[0].id)
      };
    }

    if (existingResult.rowCount > 0) {
      await finalizeAttempt(client, existingResult.rows[0].id, learnerId, [], true);
    }

    const countResult = await client.query(
      `SELECT COUNT(*)::integer AS attempt_count
       FROM assessment_attempts
       WHERE assessment_id = $1 AND learner_id = $2`,
      [id, learnerId]
    );
    if (assessment.max_attempts !== null && countResult.rows[0].attempt_count >= assessment.max_attempts) {
      return { maximumAttemptsReached: true };
    }

    const sourceQuestions = await client.query(
      `SELECT questions.id, questions.skill_id, questions.prompt, questions.answer_key,
              questions.question_type, assessment_questions.max_points,
              question_options.id AS option_id, question_options.option_text,
              question_options.is_correct, question_options.position
       FROM assessment_questions
       JOIN questions ON questions.id = assessment_questions.question_id
       JOIN question_options ON question_options.question_id = questions.id
       WHERE assessment_questions.assessment_id = $1
         AND questions.status = 'active'
       ORDER BY questions.id, question_options.position`,
      [id]
    );
    const questionsById = new Map();
    for (const row of sourceQuestions.rows) {
      const key = String(row.id);
      const question = questionsById.get(key) ?? {
        id: key,
        skillId: String(row.skill_id),
        prompt: row.prompt,
        questionType: row.question_type,
        maxPoints: Number(row.max_points),
        explanation: readJson(row.answer_key)?.explanation ?? "",
        options: []
      };
      question.options.push({
        id: String(row.option_id),
        text: row.option_text,
        isCorrect: row.is_correct
      });
      questionsById.set(key, question);
    }
    const questions = [...questionsById.values()];
    if (questions.length !== assessment.question_count) {
      throw createError(409, "Assessment question pool is incomplete");
    }

    for (const question of questions) {
      if (
        question.options.length < MIN_OPTION_COUNT ||
        question.options.length > MAX_OPTION_COUNT ||
        question.options.filter((option) => option.isCorrect).length !== 1
      ) {
        throw createError(409, "Assessment contains a question with invalid answer options");
      }
    }

    const maxPoints = questions.reduce((total, question) => total + question.maxPoints, 0);
    if (maxPoints <= 0) {
      throw createError(409, "Assessment has no gradable questions");
    }
    const attemptCount = countResult.rows[0].attempt_count;
    const attemptResult = await client.query(
      `INSERT INTO assessment_attempts (
         assessment_id, learner_id, enrollment_id, attempt_number, status,
         started_at, expires_at, max_points, passing_percent_snapshot,
         grading_rubric_snapshot
       ) VALUES (
         $1, $2, $3, $4, 'in_progress', NOW(),
         NOW() + ($5 * INTERVAL '1 second'), $6, $7, NULL
       )
       RETURNING id, assessment_id, attempt_number, status, started_at, expires_at`,
      [
        id,
        learnerId,
        enrollmentId,
        attemptCount + 1,
        assessment.time_limit_seconds,
        maxPoints,
        assessment.passing_percent
      ]
    );
    const attempt = attemptResult.rows[0];

    for (const [index, question] of questions.entries()) {
      const answerKey = question.options.find((option) => option.isCorrect);
      const snapshot = {
        prompt: question.prompt,
        question_type: question.questionType,
        explanation: question.explanation,
        options: question.options.map(({ id: optionId, text }) => ({
          id: optionId,
          text
        }))
      };
      await client.query(
        `INSERT INTO attempt_questions (
           attempt_id, question_id, skill_id, position, question_snapshot,
           answer_key_snapshot, max_points
         ) VALUES ($1, $2, $3, $4, $5::jsonb, $6::jsonb, $7)`,
        [
          attempt.id,
          question.id,
          question.skillId,
          index + 1,
          JSON.stringify(snapshot),
          JSON.stringify({
            correct_option_id: answerKey.id,
              correct_option_text: answerKey.text,
              explanation: question.explanation
          }),
          question.maxPoints
        ]
      );
    }

    return {
      ...attempt,
      title: assessment.title,
      questions: await getAttemptQuestions(client, attempt.id)
    };
  });

  if (attempt.maximumAttemptsReached) {
    throw createError(409, "Maximum number of attempts reached");
  }
  return attempt;
} */

/* async function startAttempt(assessmentId, learnerId) {
    const client = await pool.connect();

    try {
        await client.query("BEGIN");

        // =====================================================
        // 1. Get assessment
        // =====================================================
        const assessmentResult = await client.query(
            `
            SELECT
                a.id,
                a.course_id,
                a.lesson_id,
                a.assigned_learner_id,
                a.title,
                a.purpose,
                a.response_mode,
                a.status,
                a.question_count,
                a.time_limit_seconds,
                a.opens_at,
                a.due_at,
                a.max_attempts,
                a.passing_percent
            FROM assessments a
            WHERE a.id = $1
            FOR UPDATE
            `,
            [assessmentId]
        );

        if (assessmentResult.rows.length === 0) {
            throw new Error("Assessment not found");
        }

        const assessment = assessmentResult.rows[0];

        // =====================================================
        // 2. Check assessment status
        // =====================================================
        if (assessment.status !== "published") {
            throw new Error("Assessment is not published");
        }

        // =====================================================
        // 3. Check opens_at
        // =====================================================
        const now = new Date();

        if (
            assessment.opens_at &&
            new Date(assessment.opens_at) > now
        ) {
            throw new Error("Assessment is not open yet");
        }

        // =====================================================
        // 4. Check due_at
        // =====================================================
        if (
            assessment.due_at &&
            new Date(assessment.due_at) < now
        ) {
            throw new Error("Assessment is past its due date");
        }

        // =====================================================
        // 5. Check assigned learner
        // =====================================================
        if (
            assessment.assigned_learner_id !== null &&
            String(assessment.assigned_learner_id) !==
                String(learnerId)
        ) {
            throw new Error(
                "This assessment is not assigned to this learner"
            );
        }

        // =====================================================
        // 6. Check enrollment
        // =====================================================
        let enrollmentId = null;

        if (assessment.course_id !== null) {
            const enrollmentResult = await client.query(
                `
                SELECT
                    id
                FROM enrollments
                WHERE learner_id = $1
                  AND course_id = $2
                  AND status = 'active'
                LIMIT 1
                `,
                [
                    learnerId,
                    assessment.course_id
                ]
            );

            if (enrollmentResult.rows.length === 0) {
                throw new Error(
                    "Learner is not enrolled in this course"
                );
            }

            enrollmentId =
                enrollmentResult.rows[0].id;
        }

        // =====================================================
        // 7. Check existing in-progress attempt
        // =====================================================
        const existingAttemptResult =
            await client.query(
                `
                SELECT
                    id
                FROM assessment_attempts
                WHERE assessment_id = $1
                  AND learner_id = $2
                  AND status = 'in_progress'
                ORDER BY started_at DESC
                LIMIT 1
                `,
                [
                    assessmentId,
                    learnerId
                ]
            );

        if (existingAttemptResult.rows.length > 0) {
            const existingAttemptId =
                existingAttemptResult.rows[0].id;

            await client.query("COMMIT");

            return await getAttemptForLearner(
                existingAttemptId,
                learnerId
            );
        }

        // =====================================================
        // 8. Check maximum attempts
        // =====================================================
        const attemptsCountResult =
            await client.query(
                `
                SELECT COUNT(*)::int AS count
                FROM assessment_attempts
                WHERE assessment_id = $1
                  AND learner_id = $2
                `,
                [
                    assessmentId,
                    learnerId
                ]
            );

        const attemptsUsed =
            attemptsCountResult.rows[0].count;

        if (
            assessment.max_attempts !== null &&
            attemptsUsed >= assessment.max_attempts
        ) {
            throw new Error(
                "Maximum number of attempts reached"
            );
        }

        // =====================================================
        // 9. Get questions
        //
        // assessment_questions has NO position column.
        // Therefore we order by question ID.
        // =====================================================
        const sourceQuestionsResult =
            await client.query(
                `
                SELECT
                    q.id,
                    q.skill_id,
                    q.prompt,
                    q.question_type,
                    q.media_url,
                    q.answer_key,
                    aq.max_points,
                    aq.is_required
                FROM assessment_questions aq
                JOIN questions q
                    ON q.id = aq.question_id
                WHERE aq.assessment_id = $1
                  AND q.status = 'active'
                ORDER BY q.id ASC
                `,
                [assessmentId]
            );

        if (
            sourceQuestionsResult.rows.length === 0
        ) {
            throw new Error(
                "Assessment has no active questions"
            );
        }

        // =====================================================
        // 10. Get all options
        // =====================================================
        const questionIds =
            sourceQuestionsResult.rows.map(
                row => row.id
            );

        const optionsResult =
            await client.query(
                `
                SELECT
                    id,
                    question_id,
                    option_text,
                    is_correct,
                    position
                FROM question_options
                WHERE question_id = ANY($1::bigint[])
                ORDER BY
                    question_id ASC,
                    position ASC
                `,
                [questionIds]
            );

        // =====================================================
        // 11. Group options by question
        // =====================================================
        const optionsByQuestionId =
            new Map();

        for (const option of optionsResult.rows) {
            if (
                !optionsByQuestionId.has(
                    option.question_id
                )
            ) {
                optionsByQuestionId.set(
                    option.question_id,
                    []
                );
            }

            optionsByQuestionId
                .get(option.question_id)
                .push(option);
        }

        // =====================================================
        // 12. Build question snapshots
        // =====================================================
        const questionsById =
            sourceQuestionsResult.rows.map(
                row => {

                    const options =
                        optionsByQuestionId.get(
                            row.id
                        ) || [];

                    if (options.length < MIN_OPTION_COUNT || options.length > MAX_OPTION_COUNT) {
                        throw new Error(
                            `Question ${row.id} must have between ${MIN_OPTION_COUNT} and ${MAX_OPTION_COUNT} options`
                        );
                    }

                    const correctOptions =
                        options.filter(
                            option =>
                                option.is_correct
                        );

                    if (
                        correctOptions.length !== 1
                    ) {
                        throw new Error(
                            `Question ${row.id} must have exactly 1 correct option`
                        );
                    }

                    return {
                        questionId:
                            String(row.id),

                        // IMPORTANT:
                        // SQL NULL stays JavaScript null.
                        skillId:
                            row.skill_id === null
                                ? null
                                : String(
                                    row.skill_id
                                ),

                        prompt:
                            row.prompt,

                        questionType:
                            row.question_type,

                        mediaUrl:
                            row.media_url,

                        maxPoints:
                            Number(
                                row.max_points
                            ),

                        isRequired:
                            row.is_required,

                        options:
                            options.map(
                                option => ({
                                    id:
                                        String(
                                            option.id
                                        ),
                                    text:
                                        option.option_text,
                                    position:
                                        option.position
                                })
                            ),

                        answerKey: {
                            correctOptionId:
                                String(
                                    correctOptions[0]
                                        .id
                                ),
                            correctOptionText: correctOptions[0].option_text
                        }
                    };
                }
            );

        // =====================================================
        // 13. Calculate attempt expiration
        // =====================================================
        const startedAt = new Date();

        let expiresAt;

        if (
            assessment.time_limit_seconds !== null &&
            assessment.time_limit_seconds > 0
        ) {
            expiresAt =
                new Date(
                    startedAt.getTime() +
                    assessment.time_limit_seconds *
                        1000
                );
        } else {
            // Schema requires expires_at NOT NULL.
            // If there is no time limit, use a very distant date.
            expiresAt =
                new Date(
                    startedAt.getTime() +
                    100 * 365 * 24 * 60 * 60 * 1000
                );
        }

        // =====================================================
        // 14. Calculate total max points
        // =====================================================
        const maxPoints =
            questionsById.reduce(
                (total, question) =>
                    total +
                    question.maxPoints,
                0
            );

        // =====================================================
        // 15. Create assessment attempt
        // =====================================================
        const attemptResult =
            await client.query(
                `
                INSERT INTO assessment_attempts (
                    assessment_id,
                    learner_id,
                    enrollment_id,
                    attempt_number,
                    status,
                    started_at,
                    expires_at,
                    max_points,
                    passing_percent_snapshot
                )
                VALUES (
                    $1,
                    $2,
                    $3,
                    $4,
                    'in_progress',
                    $5,
                    $6,
                    $7,
                    $8
                )
                RETURNING
                    id,
                    assessment_id,
                    learner_id,
                    enrollment_id,
                    attempt_number,
                    status,
                    started_at,
                    expires_at
                `,
                [
                    assessmentId,
                    learnerId,
                    enrollmentId,
                    attemptsUsed + 1,
                    startedAt,
                    expiresAt,
                    maxPoints,
                    assessment.passing_percent
                ]
            );

        const attempt =
            attemptResult.rows[0];

        // =====================================================
        // 16. Insert question snapshots
        // =====================================================
        for (
            let i = 0;
            i < questionsById.length;
            i++
        ) {
            const question =
                questionsById[i];

            await client.query(
                `
                INSERT INTO attempt_questions (
                    attempt_id,
                    question_id,
                    skill_id,
                    position,
                    question_snapshot,
                    answer_key_snapshot,
                    max_points
                )
                VALUES (
                    $1,
                    $2,
                    $3,
                    $4,
                    $5::jsonb,
                    $6::jsonb,
                    $7
                )
                `,
                [
                    attempt.id,

                    question.questionId,

                    // Can now legitimately be NULL
                    question.skillId,

                    i + 1,

                    JSON.stringify({
                        prompt:
                            question.prompt,
                        question_type:
                            question.questionType,
                        media_url:
                            question.mediaUrl,
                        options:
                            question.options
                    }),

                    JSON.stringify(
                        question.answerKey
                    ),

                    question.maxPoints
                ]
            );
        }

        // =====================================================
        // 17. Commit transaction
        // =====================================================
        await client.query("COMMIT");

        // =====================================================
        // 18. Return attempt
        // =====================================================
        return {
            id:
                String(attempt.id),

            assessment_id:
                String(
                    attempt.assessment_id
                ),

            learner_id:
                String(
                    attempt.learner_id
                ),

            enrollment_id:
                attempt.enrollment_id === null
                    ? null
                    : String(
                        attempt.enrollment_id
                    ),

            attempt_number:
                attempt.attempt_number,

            status:
                attempt.status,

            started_at:
                attempt.started_at,

            expires_at:
                attempt.expires_at,

            time_limit_seconds:
                assessment.time_limit_seconds,

            passing_percent:
                Number(
                    assessment.passing_percent
                ),

            questions:
                questionsById.map(
                    question => ({
                        question_id:
                            question.questionId,

                        skill_id:
                            question.skillId,

                        prompt:
                            question.prompt,

                        question_type:
                            question.questionType,

                        media_url:
                            question.mediaUrl,

                        options:
                            question.options.map(
                                option => ({
                                    id:
                                        option.id,
                                    text:
                                        option.text,
                                    position:
                                        option.position
                                })
                            )
                    })
                )
        };

    } catch (error) {
        await client.query("ROLLBACK");
        throw error;
    } finally {
        client.release();
    }
} */

async function startAttempt(assessmentId, learnerId) {
    const client = await pool.connect();

    try {
        await client.query("BEGIN");

        // =====================================================
        // 1. Get assessment
        // =====================================================
        const assessmentResult = await client.query(
            `
            SELECT
                a.id,
                a.course_id,
                a.lesson_id,
                a.assigned_learner_id,
                a.title,
                a.purpose,
                a.response_mode,
                a.status,
                a.question_count,
                a.time_limit_seconds,
                a.opens_at,
                a.due_at,
                a.max_attempts,
                a.passing_percent
            FROM assessments a
            WHERE a.id = $1
            FOR UPDATE
            `,
            [assessmentId]
        );

        if (assessmentResult.rows.length === 0) {
            throw new Error("Assessment not found");
        }

        const assessment = assessmentResult.rows[0];

        // =====================================================
        // 2. Check assessment status
        // =====================================================
        if (assessment.status !== "published") {
            throw new Error("Assessment is not published");
        }

        // =====================================================
        // 3. Check opens_at
        // =====================================================
        const now = new Date();

        if (
            assessment.opens_at &&
            new Date(assessment.opens_at) > now
        ) {
            throw new Error("Assessment is not open yet");
        }

        // =====================================================
        // 4. Check due_at
        // =====================================================
        if (
            assessment.due_at &&
            new Date(assessment.due_at) < now
        ) {
            throw new Error("Assessment is past its due date");
        }

        // =====================================================
        // 5. Check assigned learner
        // =====================================================
        if (
            assessment.assigned_learner_id !== null &&
            String(assessment.assigned_learner_id) !==
                String(learnerId)
        ) {
            throw new Error(
                "This assessment is not assigned to this learner"
            );
        }

        // =====================================================
        // 6. Check enrollment
        // =====================================================
        let enrollmentId = null;

        if (assessment.course_id !== null) {
            const enrollmentResult = await client.query(
                `
                SELECT
                    id
                FROM enrollments
                WHERE learner_id = $1
                  AND course_id = $2
                  AND status = 'active'
                LIMIT 1
                `,
                [
                    learnerId,
                    assessment.course_id
                ]
            );

            if (enrollmentResult.rows.length === 0) {
                throw new Error(
                    "Learner is not enrolled in this course"
                );
            }

            enrollmentId =
                enrollmentResult.rows[0].id;
        }

        // =====================================================
        // 7. Check existing in-progress attempt
        // =====================================================
        const existingAttemptResult =
            await client.query(
                `
                SELECT
                    id
                FROM assessment_attempts
                WHERE assessment_id = $1
                  AND learner_id = $2
                  AND status = 'in_progress'
                ORDER BY started_at DESC
                LIMIT 1
                `,
                [
                    assessmentId,
                    learnerId
                ]
            );

        if (existingAttemptResult.rows.length > 0) {
            const existingAttemptId =
                existingAttemptResult.rows[0].id;

            await client.query("COMMIT");

            return await getAttemptForLearner(
                existingAttemptId,
                learnerId
            );
        }

        // =====================================================
        // 8. Check maximum attempts
        // =====================================================
        const attemptsCountResult =
            await client.query(
                `
                SELECT COUNT(*)::int AS count
                FROM assessment_attempts
                WHERE assessment_id = $1
                  AND learner_id = $2
                `,
                [
                    assessmentId,
                    learnerId
                ]
            );

        const attemptsUsed =
            attemptsCountResult.rows[0].count;

        if (
            assessment.max_attempts !== null &&
            attemptsUsed >= assessment.max_attempts
        ) {
            throw new Error(
                "Maximum number of attempts reached"
            );
        }

        // =====================================================
        // 9. Get questions
        //
        // assessment_questions has NO position column.
        // Therefore we order by question ID.
        // =====================================================
       const sourceQuestionsResult =
    await client.query(
        `
        SELECT
            q.id,
            q.skill_id,
            q.prompt,
            q.question_type,
            q.media_url,
            q.answer_key,
            aq.max_points,
            aq.is_required
        FROM assessment_questions aq
        JOIN questions q
            ON q.id = aq.question_id
        WHERE aq.assessment_id = $1
          AND q.status = 'active'
        ORDER BY q.id ASC
        `,
        [assessmentId]
    );

if (sourceQuestionsResult.rows.length === 0) {
    throw new Error(
        "Assessment has no active questions"
    );
}

        // =====================================================
        // 10. Get all options
        // =====================================================
      const questionIds =
    sourceQuestionsResult.rows
        .filter(
            row =>
                row.question_type ===
                    "single_choice" ||
                row.question_type ===
                    "multiple_choice"
        )
        .map(row => row.id);

let optionsResult = {
    rows: []
};

if (questionIds.length > 0) {
    optionsResult =
        await client.query(
            `
            SELECT
                id,
                question_id,
                option_text,
                is_correct,
                position
            FROM question_options
            WHERE question_id = ANY($1::bigint[])
            ORDER BY
                question_id ASC,
                position ASC
            `,
            [questionIds]
        );
}

        // =====================================================
        // 11. Group options by question
        // =====================================================
        const optionsByQuestionId = new Map();

for (const option of optionsResult.rows) {
    const key = String(option.question_id);

    if (!optionsByQuestionId.has(key)) {
        optionsByQuestionId.set(key, []);
    }

    optionsByQuestionId
        .get(key)
        .push(option);
}

const questionsById =
    sourceQuestionsResult.rows.map(row => {

        const questionType =
            row.question_type;

        const isChoiceQuestion =
            questionType === "single_choice" ||
            questionType === "multiple_choice";

        const options =
            optionsByQuestionId.get(
                String(row.id)
            ) || [];

        // ---------------------------------------------
        // Validate MCQ only
        // ---------------------------------------------

        if (isChoiceQuestion) {

            if (options.length < MIN_OPTION_COUNT || options.length > MAX_OPTION_COUNT) {
                throw new Error(
                    `Question ${row.id} must have between ${MIN_OPTION_COUNT} and ${MAX_OPTION_COUNT} options`
                );
            }

            const correctOptions =
                options.filter(
                    option =>
                        option.is_correct
                );

            if (
                questionType === "single_choice" &&
                correctOptions.length !== 1
            ) {
                throw new Error(
                    `Question ${row.id} must have exactly 1 correct option`
                );
            }

            return {
                questionId:
                    String(row.id),

                skillId:
                    row.skill_id === null
                        ? null
                        : String(row.skill_id),

                prompt:
                    row.prompt,

                questionType,

                mediaUrl:
                    row.media_url,

                maxPoints:
                    Number(row.max_points),

                isRequired:
                    row.is_required,

                options:
                    options.map(option => ({
                        id:
                            String(option.id),
                        text:
                            option.option_text,
                        position:
                            option.position
                    })),

                answerKey: {
                    correctOptionId:
                        String(
                            correctOptions[0].id
                        ),

                    correctOptionText:
                        correctOptions[0]
                            .option_text
                }
            };
        }

        // ---------------------------------------------
        // Essay / Writing
        // ---------------------------------------------

        if (questionType === "essay") {

            return {
                questionId:
                    String(row.id),

                skillId:
                    row.skill_id === null
                        ? null
                        : String(row.skill_id),

                prompt:
                    row.prompt,

                questionType:
                    "essay",

                mediaUrl:
                    row.media_url,

                maxPoints:
                    Number(row.max_points),

                isRequired:
                    row.is_required,

                // Essay has NO options
                options: [],

                // Essay is manually graded.
                // No correct answer exists.
                answerKey: null
            };
        }

        throw new Error(
            `Unsupported question type: ${questionType}`
        );
    });

        // =====================================================
        // 13. Calculate attempt expiration
        // =====================================================
        const startedAt = new Date();

        let expiresAt;

        if (
            assessment.time_limit_seconds !== null &&
            assessment.time_limit_seconds > 0
        ) {
            expiresAt =
                new Date(
                    startedAt.getTime() +
                    assessment.time_limit_seconds *
                        1000
                );
        } else {
            // Schema requires expires_at NOT NULL.
            // If there is no time limit, use a very distant date.
            expiresAt =
                new Date(
                    startedAt.getTime() +
                    100 * 365 * 24 * 60 * 60 * 1000
                );
        }

        // =====================================================
        // 14. Calculate total max points
        // =====================================================
        const maxPoints =
            questionsById.reduce(
                (total, question) =>
                    total +
                    question.maxPoints,
                0
            );

        // =====================================================
        // 15. Create assessment attempt
        // =====================================================
        const attemptResult =
            await client.query(
                `
                INSERT INTO assessment_attempts (
                    assessment_id,
                    learner_id,
                    enrollment_id,
                    attempt_number,
                    status,
                    started_at,
                    expires_at,
                    max_points,
                    passing_percent_snapshot
                )
                VALUES (
                    $1,
                    $2,
                    $3,
                    $4,
                    'in_progress',
                    $5,
                    $6,
                    $7,
                    $8
                )
                RETURNING
                    id,
                    assessment_id,
                    learner_id,
                    enrollment_id,
                    attempt_number,
                    status,
                    started_at,
                    expires_at
                `,
                [
                    assessmentId,
                    learnerId,
                    enrollmentId,
                    attemptsUsed + 1,
                    startedAt,
                    expiresAt,
                    maxPoints,
                    assessment.passing_percent
                ]
            );

        const attempt =
            attemptResult.rows[0];

        // =====================================================
        // 16. Insert question snapshots
        // =====================================================
        for (
            let i = 0;
            i < questionsById.length;
            i++
        ) {
            const question =
                questionsById[i];

            // CHANGE:
            // Return the generated attempt_questions.id
            const attemptQuestionResult =
                await client.query(
                    `
                    INSERT INTO attempt_questions (
                        attempt_id,
                        question_id,
                        skill_id,
                        position,
                        question_snapshot,
                        answer_key_snapshot,
                        max_points
                    )
                    VALUES (
                        $1,
                        $2,
                        $3,
                        $4,
                        $5::jsonb,
                        $6::jsonb,
                        $7
                    )
                    RETURNING id
                    `,
                    [
                        attempt.id,

                        question.questionId,

                        // Can now legitimately be NULL
                        question.skillId,

                        i + 1,

                        JSON.stringify({
                            prompt:
                                question.prompt,
                            question_type:
                                question.questionType,
                            media_url:
                                question.mediaUrl,
                            options:
                                question.options
                        }),

                        JSON.stringify(
                            question.answerKey
                        ),

                        question.maxPoints
                    ]
                );

            // CHANGE:
            // Save the generated attempt_questions.id
            question.attemptQuestionId =
                String(
                    attemptQuestionResult.rows[0].id
                );
        }

        // =====================================================
        // 17. Commit transaction
        // =====================================================
        await client.query("COMMIT");

        // =====================================================
        // 18. Return attempt
        // =====================================================
        return {
            id:
                String(attempt.id),

            assessment_id:
                String(
                    attempt.assessment_id
                ),

            learner_id:
                String(
                    attempt.learner_id
                ),

            enrollment_id:
                attempt.enrollment_id === null
                    ? null
                    : String(
                        attempt.enrollment_id
                    ),

            attempt_number:
                attempt.attempt_number,

            status:
                attempt.status,

            started_at:
                attempt.started_at,

            expires_at:
                attempt.expires_at,

            time_limit_seconds:
                assessment.time_limit_seconds,

            passing_percent:
                Number(
                    assessment.passing_percent
                ),

            questions:
                questionsById.map(
                    question => ({
                        // CHANGE:
                        // This is the ID required by
                        // POST /attempts/:attemptId/submit
                        attempt_question_id:
                            question.attemptQuestionId,

                        question_id:
                            question.questionId,

                        skill_id:
                            question.skillId,

                        prompt:
                            question.prompt,

                        question_type:
                            question.questionType,

                        media_url:
                            question.mediaUrl,

                        options:
                            question.options.map(
                                option => ({
                                    id:
                                        option.id,
                                    text:
                                        option.text,
                                    position:
                                        option.position
                                })
                            )
                    })
                )
        };

    } catch (error) {
        await client.query("ROLLBACK");
        throw error;
    } finally {
        client.release();
    }
}

/* async function persistAnswers(client, attemptId, answers) {
  const validatedAnswers = validateAnswers(answers);
  if (validatedAnswers.length === 0) {
    return;
  }

  const attemptQuestions = await client.query(
    `SELECT id, question_snapshot
     FROM attempt_questions
     WHERE attempt_id = $1`,
    [attemptId]
  );
  const questionsById = new Map(
    attemptQuestions.rows.map((question) => [String(question.id), readJson(question.question_snapshot)])
  );

  for (const answer of validatedAnswers) {
    const snapshot = questionsById.get(answer.attemptQuestionId);
    if (!snapshot) {
      throw createError(400, "An answer references a question outside this attempt");
    }
    if (!snapshot.options.some((option) => String(option.id) === answer.selectedOptionId)) {
      throw createError(400, "An answer references an option outside its question");
    }

    await client.query(
      `INSERT INTO attempt_answers (
         attempt_question_id, answer_payload, awarded_points, feedback, answered_at
       ) VALUES ($1, $2::jsonb, NULL, NULL, NOW())
       ON CONFLICT (attempt_question_id)
       DO UPDATE SET answer_payload = EXCLUDED.answer_payload,
                     awarded_points = NULL,
                     feedback = NULL,
                     answered_at = NOW(),
                     graded_by = NULL,
                     graded_at = NULL`,
      [answer.attemptQuestionId, JSON.stringify({ selected_option_id: answer.selectedOptionId })]
    );
  }
} */
async function persistAnswers(client, attemptId, answers) {
  const validatedAnswers = validateAnswers(answers);

  if (validatedAnswers.length === 0) {
    return;
  }

  // Get the questions belonging to this attempt.
  const attemptQuestions = await client.query(
    `
    SELECT id, question_snapshot
    FROM attempt_questions
    WHERE attempt_id = $1
    `,
    [attemptId]
  );

  const questionsById = new Map(
    attemptQuestions.rows.map((question) => [
      String(question.id),
      readJson(question.question_snapshot)
    ])
  );

  for (const answer of validatedAnswers) {
    const snapshot = questionsById.get(
      String(answer.attemptQuestionId)
    );

    if (!snapshot) {
      throw createError(
        400,
        "An answer references a question outside this attempt"
      );
    }

    // ==========================================================
    // ESSAY / WRITING
    // ==========================================================
    if (snapshot.question_type === "essay") {
      const text = answer.text ?? "";

      if (typeof text !== "string") {
        throw createError(
          400,
          "Essay answer text must be a string"
        );
      }

      // Optional but recommended:
      // prevent submitting an enormous payload.
      if (text.length > 10000) {
        throw createError(
          400,
          "Essay answer is too long"
        );
      }

      await client.query(
        `
        INSERT INTO attempt_answers (
          attempt_question_id,
          answer_payload,
          awarded_points,
          feedback,
          answered_at
        )
        VALUES ($1, $2::jsonb, NULL, NULL, NOW())

        ON CONFLICT (attempt_question_id)
        DO UPDATE SET
          answer_payload = EXCLUDED.answer_payload,
          awarded_points = NULL,
          feedback = NULL,
          answered_at = NOW(),
          graded_by = NULL,
          graded_at = NULL
        `,
        [
          answer.attemptQuestionId,
          JSON.stringify({
            text
          })
        ]
      );

      continue;
    }

    // ==========================================================
    // MCQ
    // ==========================================================
    if (
      snapshot.question_type === "single_choice" ||
      snapshot.question_type === "multiple_choice"
    ) {
      const selectedOptionId = answer.selectedOptionId;

      if (!selectedOptionId) {
        throw createError(
          400,
          "A choice question requires a selected option"
        );
      }

      const options = Array.isArray(snapshot.options)
        ? snapshot.options
        : [];

      const optionExists = options.some(
        (option) =>
          String(option.id) === String(selectedOptionId)
      );

      if (!optionExists) {
        throw createError(
          400,
          "An answer references an option outside its question"
        );
      }

      await client.query(
        `
        INSERT INTO attempt_answers (
          attempt_question_id,
          answer_payload,
          awarded_points,
          feedback,
          answered_at
        )
        VALUES ($1, $2::jsonb, NULL, NULL, NOW())

        ON CONFLICT (attempt_question_id)
        DO UPDATE SET
          answer_payload = EXCLUDED.answer_payload,
          awarded_points = NULL,
          feedback = NULL,
          answered_at = NOW(),
          graded_by = NULL,
          graded_at = NULL
        `,
        [
          answer.attemptQuestionId,
          JSON.stringify({
            selected_option_id: selectedOptionId
          })
        ]
      );

      continue;
    }

    throw createError(
      400,
      `Unsupported question type: ${snapshot.question_type}`
    );
  }
}


async function updateCourseProgress(client, attempt) {
  if (!attempt.enrollment_id || !attempt.lesson_id) {
    return;
  }

  const lessonResult = await client.query(
    `SELECT lessons.id, lessons.is_required, chapters.course_id
     FROM lessons
     JOIN chapters ON chapters.id = lessons.chapter_id
     WHERE lessons.id = $1`,
    [attempt.lesson_id]
  );
  if (lessonResult.rowCount === 0) {
    return;
  }
  const lesson = lessonResult.rows[0];

  const completionResult = await client.query(
    `SELECT
       NOT EXISTS (
         SELECT 1
         FROM videos
         LEFT JOIN video_progress
           ON video_progress.video_id = videos.id
          AND video_progress.enrollment_id = $1
         WHERE videos.lesson_id = $2
           AND video_progress.completed_at IS NULL
       ) AS videos_complete,
       NOT EXISTS (
         SELECT 1
         FROM lesson_materials
         LEFT JOIN material_progress
           ON material_progress.material_id = lesson_materials.id
          AND material_progress.enrollment_id = $1
         WHERE lesson_materials.lesson_id = $2
           AND lesson_materials.is_required = TRUE
           AND material_progress.completed_at IS NULL
       ) AS materials_complete,
       NOT EXISTS (
         SELECT 1
         FROM assessments
         WHERE assessments.lesson_id = $2
           AND assessments.is_required = TRUE
           AND assessments.status = 'published'
           AND NOT EXISTS (
             SELECT 1
             FROM assessment_attempts
             WHERE assessment_attempts.assessment_id = assessments.id
               AND assessment_attempts.enrollment_id = $1
               AND assessment_attempts.learner_id = $3
               AND assessment_attempts.status = 'graded'
               AND assessment_attempts.is_passed = TRUE
           )
       ) AS assessments_complete`,
    [attempt.enrollment_id, attempt.lesson_id, attempt.learner_id]
  );
  const { videos_complete: videosComplete, materials_complete: materialsComplete, assessments_complete: assessmentsComplete } =
    completionResult.rows[0];
  const isLessonComplete = videosComplete && materialsComplete && assessmentsComplete;

  await client.query(
    `INSERT INTO lesson_progress (
       enrollment_id, lesson_id, status, started_at, last_accessed_at, completed_at
     ) VALUES (
       $1, $2, $3, NOW(), NOW(), CASE WHEN $4 THEN NOW() ELSE NULL END
     )
     ON CONFLICT (enrollment_id, lesson_id)
     DO UPDATE SET
       status = CASE
         WHEN lesson_progress.status = 'completed' OR EXCLUDED.status = 'completed' THEN 'completed'
         ELSE 'in_progress'
       END,
       last_accessed_at = NOW(),
       completed_at = CASE
         WHEN lesson_progress.status = 'completed' THEN lesson_progress.completed_at
         WHEN EXCLUDED.status = 'completed' THEN NOW()
         ELSE NULL
       END`,
    [
      attempt.enrollment_id,
      attempt.lesson_id,
      isLessonComplete ? "completed" : "in_progress",
      isLessonComplete
    ]
  );

  if (!lesson.is_required) {
    return;
  }

  await client.query(
    `UPDATE enrollments
     SET status = 'completed', completed_at = COALESCE(completed_at, NOW())
     WHERE id = $1
       AND status = 'active'
       AND NOT EXISTS (
         SELECT 1
         FROM lessons
         JOIN chapters ON chapters.id = lessons.chapter_id
         WHERE chapters.course_id = $2
           AND lessons.is_required = TRUE
           AND NOT EXISTS (
             SELECT 1
             FROM lesson_progress
             WHERE lesson_progress.enrollment_id = enrollments.id
               AND lesson_progress.lesson_id = lessons.id
               AND lesson_progress.status = 'completed'
           )
       )`,
    [attempt.enrollment_id, lesson.course_id]
  );
}

/* async function finalizeAttempt(client, attemptId, learnerId, answers = [], isTimeout = false) {
  const attemptResult = await client.query(
    `SELECT assessment_attempts.*, assessments.lesson_id
     FROM assessment_attempts
     JOIN assessments ON assessments.id = assessment_attempts.assessment_id
     WHERE assessment_attempts.id = $1
       AND assessment_attempts.learner_id = $2
     FOR UPDATE OF assessment_attempts`,
    [attemptId, learnerId]
  );
  if (attemptResult.rowCount === 0) {
    throw createError(404, "Assessment attempt not found");
  }
  const attempt = attemptResult.rows[0];
  if (attempt.status !== "in_progress") {
    throw createError(409, "This assessment attempt has already been submitted");
  }
  const timedOut = isTimeout || (await client.query(
    `SELECT expires_at <= NOW() AS is_expired
     FROM assessment_attempts
     WHERE id = $1`,
    [attemptId]
  )).rows[0].is_expired;

  if (!timedOut) {
    await persistAnswers(client, attemptId, answers);
  }

  const questionsResult = await client.query(
    `SELECT attempt_questions.id, attempt_questions.answer_key_snapshot,
            attempt_questions.max_points, attempt_answers.answer_payload
     FROM attempt_questions
     LEFT JOIN attempt_answers ON attempt_answers.attempt_question_id = attempt_questions.id
     WHERE attempt_questions.attempt_id = $1
     ORDER BY attempt_questions.position`,
    [attemptId]
  );
  const answerMap = new Map(
    questionsResult.rows
      .filter((question) => question.answer_payload)
      .map((question) => [
        String(question.id),
        readJson(question.answer_payload)
      ])
  );
  const grade = gradeAttempt(questionsResult.rows, answerMap, attempt.passing_percent_snapshot);

  for (const question of grade.questions) {
    await client.query(
      `INSERT INTO attempt_answers (
         attempt_question_id, answer_payload, awarded_points, feedback, answered_at,
         graded_at
       ) VALUES ($1, $2::jsonb, $3, NULL, NOW(), NOW())
       ON CONFLICT (attempt_question_id)
       DO UPDATE SET awarded_points = EXCLUDED.awarded_points,
                     graded_at = NOW()`,
      [
        question.id,
        JSON.stringify({ selected_option_id: question.selectedOptionId }),
        question.awardedPoints
      ]
    );
  }

  await client.query(
    `UPDATE assessment_attempts
     SET status = 'graded',
         submitted_at = NOW(),
         submission_reason = $2,
         score = $3,
         is_passed = $4,
         graded_at = NOW()
     WHERE id = $1`,
    [attemptId, timedOut ? "timeout" : "manual", grade.score, grade.isPassed]
  );

  await updateCourseProgress(client, {
    ...attempt,
    learner_id: learnerId
  });

  return { ...attempt, ...grade, status: "graded", submission_reason: timedOut ? "timeout" : "manual" };
} */
// -->>>> NEED UPDATE FROM IS_FINAL
  async function finalizeAttempt(
  client,
  attemptId,
  learnerId,
  answers,
  submissionReason
) {
  const attemptResult = await client.query(
    `
    SELECT
      aa.id,
      aa.status,
      aa.assessment_id,
      aa.learner_id,
      aa.enrollment_id,
      aa.passing_percent_snapshot,
      aa.expires_at,
      a.response_mode,
      a.purpose,
      a.lesson_id
    FROM assessment_attempts aa
    JOIN assessments a
      ON a.id = aa.assessment_id
    WHERE aa.id = $1
      AND aa.learner_id = $2
    FOR UPDATE
    `,
    [attemptId, learnerId]
  );

  if (attemptResult.rows.length === 0) {
    throw createError(404, "Assessment attempt not found");
  }

  const attempt = attemptResult.rows[0];

  if (attempt.status !== "in_progress") {
    throw createError(
      400,
      `Assessment attempt is already ${attempt.status}`
    );
  }

  // Save the latest answers before submitting.
  if (Array.isArray(answers) && answers.length > 0) {
    await persistAnswers(client, attemptId, answers);
  }

  /*
   * Get the maximum possible score.
   *
   * For your Writing assessment:
   * assessment_questions.max_points = 100
   */
  const maxPointsResult = await client.query(
    `
    SELECT COALESCE(SUM(aq.max_points), 0) AS max_points
    FROM assessment_questions aq
    WHERE aq.assessment_id = $1
    `,
    [attempt.assessment_id]
  );

  const maxPoints = Number(
    maxPointsResult.rows[0]?.max_points ?? 0
  );

  /*
   * Writing / assignment assessments are NOT automatically graded.
   *
   * Lifecycle:
   *
   * in_progress
   *      ↓
   * awaiting_grading
   *      ↓
   * instructor grades
   *      ↓
   * graded
   */
  const isWriting =
    attempt.response_mode === "file" ||
    attempt.purpose === "assignment";

  if (isWriting) {
    await client.query(
      `
      UPDATE assessment_attempts
      SET
        status = 'awaiting_grading',
        submitted_at = NOW(),
        submission_reason = $2
      WHERE id = $1
      `,
      [
        attemptId,
        submissionReason || "learner_submitted"
      ]
    );

    return {
      id: attempt.id,
      status: "awaiting_grading",
      submission_reason:
        submissionReason || "learner_submitted",
      score: null,
      maxPoints,
      isPassed: null
    };
  }

  /*
   * MCQ / automatically graded assessment
   */
  const gradingResult = await gradeAttempt(
    client,
    attemptId
  );

  const score = Number(gradingResult.score ?? 0);

  const isPassed =
    maxPoints > 0
      ? (score / maxPoints) * 100 >=
        Number(attempt.passing_percent_snapshot ?? 0)
      : false;

  await client.query(
    `
    UPDATE assessment_attempts
    SET
      status = 'graded',
      submitted_at = NOW(),
      submission_reason = $2,
      score = $3,
      is_passed = $4
    WHERE id = $1
    `,
    [
      attemptId,
      submissionReason || "learner_submitted",
      score,
      isPassed
    ]
  );

  /*
   * Keep your existing course-progress logic here
   * if your current project uses it.
   *
   * IMPORTANT:
   * updateCourseProgress() expects an attempt object,
   * not (client, learnerId, assessmentId).
   */
  await updateCourseProgress(client, {
    ...attempt,
    learner_id: learnerId
  });

  return {
    id: attempt.id,
    status: "graded",
    submission_reason:
      submissionReason || "learner_submitted",
    score,
    maxPoints,
    isPassed
  };
}

/* async function saveAttemptAnswers(attemptId, learnerId, answers) {
  const id = positiveId(attemptId, "attemptId");
  if (!Array.isArray(answers)) {
    throw createError(400, "answers must be an array");
  }

  return withTransaction(async (client) => {
    const result = await client.query(
      `SELECT id, status, (expires_at <= NOW()) AS is_expired
       FROM assessment_attempts
       WHERE id = $1 AND learner_id = $2
       FOR UPDATE`,
      [id, learnerId]
    );
    if (result.rowCount === 0) {
      throw createError(404, "Assessment attempt not found");
    }
    if (result.rows[0].status !== "in_progress") {
      throw createError(409, "This assessment attempt is no longer in progress");
    }
    if (result.rows[0].is_expired) {
      throw createError(410, "The assessment time limit has expired");
    }

    await persistAnswers(client, id, answers);
    return { attempt_id: id, saved_count: validateAnswers(answers).length };
  });
} */
async function saveAttemptAnswers(
  attemptId,
  learnerId,
  answers
) {
  const id = positiveId(
    attemptId,
    "attemptId"
  );

  if (!Array.isArray(answers)) {
    throw createError(
      400,
      "answers must be an array"
    );
  }

  return withTransaction(async (client) => {
    const result = await client.query(
      `
      SELECT
        id,
        status,
        (expires_at <= NOW()) AS is_expired
      FROM assessment_attempts
      WHERE id = $1
        AND learner_id = $2
      FOR UPDATE
      `,
      [id, learnerId]
    );

    if (result.rowCount === 0) {
      throw createError(
        404,
        "Assessment attempt not found"
      );
    }

    const attempt = result.rows[0];

    if (attempt.status !== "in_progress") {
      throw createError(
        409,
        "This assessment attempt is no longer in progress"
      );
    }

    if (attempt.is_expired) {
      throw createError(
        410,
        "The assessment time limit has expired"
      );
    }

    await persistAnswers(
      client,
      id,
      answers
    );

    return {
      attempt_id: id,
      saved_count: answers.length
    };
  });
}

/* async function submitAttempt(attemptId, learnerId, answers = []) {
  const id = positiveId(attemptId, "attemptId");
  if (!Array.isArray(answers)) {
    throw createError(400, "answers must be an array");
  }

  return withTransaction(async (client) => finalizeAttempt(client, id, learnerId, answers));
}
 */

// -->>> NEED UPDATE FROM IS_FINAL
async function submitAttempt(
  attemptId,
  learnerId,
  answers = []
) {
  const id = positiveId(
    attemptId,
    "attemptId"
  );

  if (!Array.isArray(answers)) {
    throw createError(
      400,
      "answers must be an array"
    );
  }

  return withTransaction(async (client) => {
    return finalizeAttempt(
      client,
      id,
      learnerId,
      answers
    );
  });
}

async function getAttemptResult(attemptId, learnerId) {
  const client = await pool.connect();

  try {
    const attemptResult = await client.query(
      `
      SELECT
        aa.id,
        aa.assessment_id,
        aa.learner_id,
        aa.attempt_number,
        aa.status,
        aa.score,
        aa.is_passed,
        aa.submitted_at,
        aa.submission_reason,
        aa.started_at,
        aa.expires_at,
        aa.passing_percent_snapshot,
        a.title,
        a.purpose,
        a.response_mode
      FROM assessment_attempts aa
      JOIN assessments a
        ON a.id = aa.assessment_id
      WHERE aa.id = $1
        AND aa.learner_id = $2
      `,
      [attemptId, learnerId]
    );

    if (attemptResult.rows.length === 0) {
      throw createError(
        404,
        "Assessment attempt not found"
      );
    }

    const attempt = attemptResult.rows[0];

    /*
     * A Writing assessment is allowed to be viewed
     * while waiting for instructor grading.
     */
    if (
      ![
        "submitted",
        "awaiting_grading",
        "graded"
      ].includes(attempt.status)
    ) {
      throw createError(
        400,
        "Assessment result is not available yet"
      );
    }

    /*
     * Get maximum points from assessment_questions.
     */
    const maxPointsResult = await client.query(
      `
      SELECT COALESCE(
        SUM(aq.max_points),
        0
      ) AS max_points
      FROM assessment_questions aq
      WHERE aq.assessment_id = $1
      `,
      [attempt.assessment_id]
    );

    const maxPoints = Number(
      maxPointsResult.rows[0]?.max_points ?? 0
    );

    /*
     * Get submitted answers.
     */
    const questionsResult = await client.query(
      `
      SELECT
        aq.id,
        aq.position,
        aq.question_snapshot,
        aq.answer_key_snapshot,
        aa.answer_payload,
        aa.awarded_points,
        aa.feedback
      FROM attempt_questions aq
      LEFT JOIN attempt_answers aa
        ON aa.attempt_question_id = aq.id
      WHERE aq.attempt_id = $1
      ORDER BY aq.position
      `,
      [attemptId]
    );

    const questions = questionsResult.rows.map((row) => {
      const snapshot = readJson(
        row.question_snapshot
      );

      const answer = row.answer_payload
        ? readJson(row.answer_payload)
        : null;

      /*
       * ==========================
       * WRITING / ESSAY
       * ==========================
       */
      if (snapshot.question_type === "essay") {
        return {
          attempt_question_id: String(row.id),
          position: row.position,
          prompt: snapshot.prompt,
          question_type: "essay",
          options: [],
          text: answer?.text ?? null,
          awarded_points:
            row.awarded_points !== null
              ? Number(row.awarded_points)
              : null,
          feedback: row.feedback ?? null
        };
      }

      /*
       * ==========================
       * MCQ
       * ==========================
       */
      const answerKey = readJson(
        row.answer_key_snapshot
      );

      const selectedId =
        answer?.selected_option_id
          ? String(answer.selected_option_id)
          : null;

      const correctOptionId =
        answerKey?.correctOptionId ??
        answerKey?.correct_option_id;
      const correctId =
        correctOptionId
          ? String(correctOptionId)
          : null;

      return {
        attempt_question_id: String(row.id),
        position: row.position,
        prompt: snapshot.prompt,
        question_type:
          snapshot.question_type,
        options:
          Array.isArray(snapshot.options)
            ? snapshot.options
            : [],
        selected_option_id:
          selectedId,
        is_correct:
          selectedId !== null &&
          correctId !== null &&
          selectedId === correctId,
        explanation: snapshot.explanation ?? "",
        awarded_points:
          row.awarded_points !== null
            ? Number(row.awarded_points)
            : null,
        feedback:
          row.feedback ?? null
      };
    });

    return {
      id: String(attempt.id),
      assessment_id:
        String(attempt.assessment_id),
      attempt_number:
        attempt.attempt_number,
      status: attempt.status,
      title: attempt.title,
      purpose: attempt.purpose,
      response_mode:
        attempt.response_mode,
      started_at: attempt.started_at,
      submitted_at:
        attempt.submitted_at,
      submission_reason:
        attempt.submission_reason,
      expires_at: attempt.expires_at,
      score:
        attempt.score !== null
          ? Number(attempt.score)
          : null,
      max_points: maxPoints,
      passing_percent:
        attempt.passing_percent_snapshot !== null
          ? Number(
              attempt.passing_percent_snapshot
            )
          : null,
      is_passed:
        attempt.is_passed === null
          ? null
          : Boolean(attempt.is_passed),
      questions
    };
  } finally {
    client.release();
  }
}

async function listAttemptHistory(learnerId) {
  const result = await pool.query(
    `SELECT assessment_attempts.id, assessment_attempts.assessment_id,
            assessment_attempts.attempt_number, assessment_attempts.status,
            assessment_attempts.started_at, assessment_attempts.submitted_at,
            assessment_attempts.score, assessment_attempts.max_points,
            assessment_attempts.is_passed, assessments.title,
            courses.title AS course_title, lessons.title AS lesson_title
     FROM assessment_attempts
     JOIN assessments ON assessments.id = assessment_attempts.assessment_id
     LEFT JOIN courses ON courses.id = assessments.course_id
     LEFT JOIN lessons ON lessons.id = assessments.lesson_id
     WHERE assessment_attempts.learner_id = $1
     ORDER BY assessment_attempts.started_at DESC`,
    [learnerId]
  );
  return result.rows;
}

module.exports = {
  getAuthoringData,
  createAssessment,
  listAvailableAssessments,
  startAttempt,
  getAttemptForLearner,
  saveAttemptAnswers,
  submitAttempt,
  getAttemptResult,
  listAttemptHistory
};
