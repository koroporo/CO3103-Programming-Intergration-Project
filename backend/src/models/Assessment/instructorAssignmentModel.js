
const pool = require("../../db");
const { list } = require("../../services/Notification/notificationService");

// --------------------------------------------------
// 1. List assignment submissions for an instructor's course
// --------------------------------------------------

async function listSubmissions(courseId, instructorId, status) {
  const result = await pool.query(
    `
    SELECT
      aa.id AS attempt_id,
      aa.attempt_number,
      aa.status,
      aa.started_at,
      aa.submitted_at,
      aa.max_points,
      aa.score,
      aa.is_passed,

      a.id AS assessment_id,
      a.title AS assessment_title,
      a.due_at,

      learner.id AS learner_id,
      learner.full_name AS learner_name,
      learner.email AS learner_email

    FROM assessment_attempts aa

    JOIN assessments a
      ON a.id = aa.assessment_id

    JOIN courses c
      ON c.id = a.course_id

    JOIN accounts learner
      ON learner.id = aa.learner_id

    WHERE c.id = $1
      AND c.instructor_id = $2
      AND a.purpose = 'assignment'
      AND ($3::varchar IS NULL OR aa.status = $3)

    ORDER BY aa.submitted_at DESC NULLS LAST, aa.id DESC
    `,
    [courseId, instructorId, status]
  );

  return result.rows;
}

// --------------------------------------------------
// 2. Get one assignment submission
// --------------------------------------------------

async function getSubmission(attemptId, instructorId) {
  const attemptResult = await pool.query(
    `
    SELECT
      aa.id AS attempt_id,
      aa.attempt_number,
      aa.status,
      aa.started_at,
      aa.submitted_at,
      aa.max_points,
      aa.score,
      aa.is_passed,
      aa.feedback AS overall_feedback,
      aa.graded_at,

      a.id AS assessment_id,
      a.title AS assessment_title,
      a.passing_percent,

      learner.id AS learner_id,
      learner.full_name AS learner_name,
      learner.email AS learner_email,

      c.id AS course_id,
      c.title AS course_title

    FROM assessment_attempts aa

    JOIN assessments a
      ON a.id = aa.assessment_id

    JOIN courses c
      ON c.id = a.course_id

    JOIN accounts learner
      ON learner.id = aa.learner_id

    WHERE aa.id = $1
      AND c.instructor_id = $2
      AND a.purpose = 'assignment'
    `,
    [attemptId, instructorId]
  );

  if (attemptResult.rows.length === 0) {
    return null;
  }

  const attempt = attemptResult.rows[0];

  const questionsResult = await pool.query(
    `
    SELECT
      aq.id AS attempt_question_id,
      aq.position,
      aq.question_snapshot,
      aq.max_points,

      ans.answer_payload,
      ans.awarded_points,
      ans.feedback

    FROM attempt_questions aq

    LEFT JOIN attempt_answers ans
      ON ans.attempt_question_id = aq.id

    WHERE aq.attempt_id = $1
    ORDER BY aq.position
    `,
    [attemptId]
  );

  const questions = questionsResult.rows.map((row) => {
    const snapshot =
      typeof row.question_snapshot === "string"
        ? JSON.parse(row.question_snapshot)
        : row.question_snapshot;

    const payload =
      typeof row.answer_payload === "string"
        ? JSON.parse(row.answer_payload)
        : row.answer_payload;

    return {
      attempt_question_id: String(row.attempt_question_id),
      position: row.position,
      prompt: snapshot?.prompt ?? "",
      question_type: snapshot?.question_type ?? snapshot?.type ?? null,
      media_url: snapshot?.mediaUrl ?? snapshot?.media_url ?? null,
      text: payload?.text ?? null,
      max_points: Number(row.max_points),
      awarded_points:
        row.awarded_points === null
          ? null
          : Number(row.awarded_points),
      feedback: row.feedback
    };
  });

  return {
    ...attempt,
    attempt_id: String(attempt.attempt_id),
    assessment_id: String(attempt.assessment_id),
    learner_id: String(attempt.learner_id),
    course_id: String(attempt.course_id),
    questions
  };
}

// --------------------------------------------------
// 3. Grade an assignment submission
// --------------------------------------------------

async function gradeSubmission(
  attemptId,
  instructorId,
  grades,
  overallFeedback
) {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    // Lock the attempt and verify course ownership.
    const attemptResult = await client.query(
      `
      SELECT
        aa.id,
        aa.status,
        aa.assessment_id,
        aa.max_points,
        aa.passing_percent_snapshot

      FROM assessment_attempts aa

      JOIN assessments a
        ON a.id = aa.assessment_id

      JOIN courses c
        ON c.id = a.course_id

      WHERE aa.id = $1
        AND c.instructor_id = $2
        AND a.purpose = 'assignment'

      FOR UPDATE OF aa
      `,
      [attemptId, instructorId]
    );

    if (attemptResult.rows.length === 0) {
      const error = new Error("Assignment submission not found");
      error.statusCode = 404;
      throw error;
    }

    const attempt = attemptResult.rows[0];

    if (attempt.status !== "awaiting_grading") {
      const error = new Error(
        `This submission cannot be graded because its status is ${attempt.status}`
      );
      error.statusCode = 400;
      throw error;
    }

    // Load the immutable questions belonging to this attempt.
    const questionsResult = await client.query(
      `
      SELECT
        id,
        max_points
      FROM attempt_questions
      WHERE attempt_id = $1
      ORDER BY position
      `,
      [attemptId]
    );

    const questions = questionsResult.rows;

    if (questions.length === 0) {
      const error = new Error("This attempt has no questions");
      error.statusCode = 400;
      throw error;
    }

    const questionMap = new Map(
      questions.map((question) => [
        String(question.id),
        question
      ])
    );

    // Require exactly one grade for every question.
    if (grades.length !== questions.length) {
      const error = new Error(
        "You must provide a grade for every question"
      );
      error.statusCode = 400;
      throw error;
    }

    const seenIds = new Set();
    let totalScore = 0;

    for (const grade of grades) {
      const questionId = String(grade.attemptQuestionId);
      const question = questionMap.get(questionId);

      if (!question || seenIds.has(questionId)) {
        const error = new Error(
          "Invalid or duplicate attempt question ID"
        );
        error.statusCode = 400;
        throw error;
      }

      seenIds.add(questionId);

      const points = Number(grade.awardedPoints);
      const maxPoints = Number(question.max_points);

      if (
        !Number.isFinite(points) ||
        points < 0 ||
        points > maxPoints
      ) {
        const error = new Error(
          `Points for question ${questionId} must be between 0 and ${maxPoints}`
        );
        error.statusCode = 400;
        throw error;
      }

      totalScore += points;

      // Save individual question grade and feedback.
      await client.query(
        `
        INSERT INTO attempt_answers (
          attempt_question_id,
          answer_payload,
          awarded_points,
          feedback,
          answered_at,
          graded_by,
          graded_at
        )
        VALUES (
          $1,
          '{"text":""}'::jsonb,
          $2,
          $3,
          NOW(),
          $4,
          NOW()
        )

        ON CONFLICT (attempt_question_id)
        DO UPDATE SET
          awarded_points = EXCLUDED.awarded_points,
          feedback = EXCLUDED.feedback,
          graded_by = EXCLUDED.graded_by,
          graded_at = EXCLUDED.graded_at
        `,
        [
          questionId,
          points,
          grade.feedback,
          instructorId
        ]
      );
    }

    const maxPoints = questions.reduce(
      (sum, question) => sum + Number(question.max_points),
      0
    );

    if (totalScore > maxPoints) {
      const error = new Error("Total score exceeds maximum points");
      error.statusCode = 400;
      throw error;
    }

    const passingPercent = Number(
      attempt.passing_percent_snapshot
    );

    const isPassed =
      maxPoints > 0 &&
      (totalScore / maxPoints) * 100 >= passingPercent;

    // Finalize the attempt.
    await client.query(
      `
      UPDATE assessment_attempts
      SET
        status = 'graded',
        score = $2,
        is_passed = $3,
        graded_by = $4,
        graded_at = NOW(),
        feedback = $5
      WHERE id = $1
      `,
      [
        attemptId,
        totalScore,
        isPassed,
        instructorId,
        overallFeedback
      ]
    );

    await client.query("COMMIT");

    return {
      attempt_id: String(attemptId),
      status: "graded",
      score: totalScore,
      max_points: maxPoints,
      is_passed: isPassed
    };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

const listAllAwaitingSubmissions = async (instructorId) => {
  const query = `
    SELECT
      aa.id AS attempt_id,
      aa.submitted_at,
      aa.status,
      aa.max_points,
      learner.id AS learner_id,
      learner.full_name AS learner_name,
      a.id AS assessment_id,
      a.title AS assessment_title,
      c.id AS course_id,
      c.title AS course_title
    FROM assessment_attempts aa
    JOIN assessments a ON a.id = aa.assessment_id
    JOIN courses c ON c.id = a.course_id
    JOIN accounts learner ON learner.id = aa.learner_id
    WHERE
      c.instructor_id = $1
      AND a.purpose = 'assignment'
      AND aa.status = 'awaiting_grading'
    ORDER BY aa.submitted_at ASC;
  `;

  const result = await pool.query(query, [instructorId]);
  return result.rows;
};


module.exports = {
  listSubmissions,
  listAllAwaitingSubmissions,
  getSubmission,
  gradeSubmission
};
