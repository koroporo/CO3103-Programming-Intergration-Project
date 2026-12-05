
const model = require("../../models/Assessment/instructorAssignmentModel");

function createError(statusCode, message) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function validateId(value, fieldName) {
  const id = String(value ?? "");

  if (!/^[1-9]\d*$/.test(id)) {
    throw createError(400, `${fieldName} must be a positive integer`);
  }

  return id;
}

// --------------------------------------------------
// 1. List submissions
// --------------------------------------------------

async function listSubmissions(courseId, instructorId, status) {
  const validStatuses = [
    "awaiting_grading",
    "graded"
  ];

  if (
    status &&
    status !== "all" &&
    !validStatuses.includes(status)
  ) {
    throw createError(400, "Invalid submission status");
  }

  return model.listSubmissions(
    validateId(courseId, "courseId"),
    validateId(instructorId, "instructorId"),
    !status || status === "all" ? null : status
  );
}

// --------------------------------------------------
// 2. Get submission
// --------------------------------------------------

async function getSubmission(attemptId, instructorId) {
  const result = await model.getSubmission(
    validateId(attemptId, "attemptId"),
    validateId(instructorId, "instructorId")
  );

  if (!result) {
    throw createError(404, "Assignment submission not found");
  }

  return result;
}

// --------------------------------------------------
// 3. Grade submission
// --------------------------------------------------

async function gradeSubmission(attemptId, instructorId, body) {
  if (!body || !Array.isArray(body.answers)) {
    throw createError(400, "answers must be an array");
  }

  if (typeof body.feedback !== "undefined" &&
      typeof body.feedback !== "string") {
    throw createError(400, "feedback must be a string");
  }

  const seenIds = new Set();

  const grades = body.answers.map((answer, index) => {
    const questionId = validateId(
      answer?.attempt_question_id,
      `answers[${index}].attempt_question_id`
    );

    if (seenIds.has(questionId)) {
      throw createError(400, "Duplicate question IDs are not allowed");
    }

    seenIds.add(questionId);

    const points = Number(answer?.awarded_points);

    if (!Number.isFinite(points) || points < 0) {
      throw createError(
        400,
        `answers[${index}].awarded_points must be a non-negative number`
      );
    }

    const feedback = answer?.feedback ?? "";

    if (typeof feedback !== "string") {
      throw createError(
        400,
        `answers[${index}].feedback must be a string`
      );
    }

    return {
      attemptQuestionId: questionId,
      awardedPoints: points,
      feedback
    };
  });

  const overallFeedback = body.feedback ?? "";

  return model.gradeSubmission(
    validateId(attemptId, "attemptId"),
    validateId(instructorId, "instructorId"),
    grades,
    overallFeedback
  );
}

const listAllAwaitingSubmissions = async (instructorId) => {
  return await model.listAllAwaitingSubmissions(instructorId);
};

module.exports = {
  listSubmissions,
  getSubmission,
  gradeSubmission,
  listAllAwaitingSubmissions,

};
