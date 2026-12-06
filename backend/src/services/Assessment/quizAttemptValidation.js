const { createError, positiveId } = require("../../utils/courseUltils");

const MAX_QUESTIONS = 50;
const MIN_OPTION_COUNT = 2;
const MAX_OPTION_COUNT = 6;

function validateAssessmentInput(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw createError(400, "A JSON object is required");
  }

  const title = typeof body.title === "string" ? body.title.trim() : "";
  if (!title || title.length > 250) {
    throw createError(
      400,
      "Title is required and must be at most 250 characters"
    );
  }

  // --------------------------------------------------
  // Assessment type
  // --------------------------------------------------

  const purpose =
    typeof body.purpose === "string"
      ? body.purpose.trim()
      : "lesson_quiz";

  const responseMode =
    typeof body.response_mode === "string"
      ? body.response_mode.trim()
      : "quiz";

  const validTypes = [
    {
      purpose: "lesson_quiz",
      responseMode: "quiz"
    },
    {
      purpose: "assignment",
      responseMode: "file"
    }
  ];

  const isValidType = validTypes.some(
    (type) =>
      type.purpose === purpose &&
      type.responseMode === responseMode
  );

  if (!isValidType) {
    throw createError(
      400,
      "Invalid assessment type"
    );
  }

  const isFinal = body.is_final === true;

  // --------------------------------------------------
  // Questions
  // --------------------------------------------------

  if (
    !Array.isArray(body.questions) ||
    body.questions.length === 0 ||
    body.questions.length > MAX_QUESTIONS
  ) {
    throw createError(
      400,
      `Questions must contain between 1 and ${MAX_QUESTIONS} items`
    );
  }

  // --------------------------------------------------
  // Time limit
  // --------------------------------------------------

  const timeLimit = body.time_limit_seconds ?? 1800;

  if (
    !Number.isInteger(timeLimit) ||
    timeLimit < 1 ||
    timeLimit > 86400
  ) {
    throw createError(
      400,
      "time_limit_seconds must be an integer between 1 and 86400"
    );
  }

  // --------------------------------------------------
  // Max attempts
  // --------------------------------------------------

  const maxAttempts = body.max_attempts ?? 3;

  if (
    !Number.isInteger(maxAttempts) ||
    maxAttempts < 1 ||
    maxAttempts > 100
  ) {
    throw createError(
      400,
      "max_attempts must be an integer between 1 and 100"
    );
  }

  // --------------------------------------------------
  // Passing percentage
  // --------------------------------------------------

  const passingPercent = body.passing_percent ?? 70;

  if (
    !Number.isFinite(passingPercent) ||
    passingPercent < 0 ||
    passingPercent > 100
  ) {
    throw createError(
      400,
      "passing_percent must be a number between 0 and 100"
    );
  }

  let dueAt = null;
  if (body.due_at !== undefined && body.due_at !== null && body.due_at !== "") {
    if (typeof body.due_at !== "string" || !Number.isFinite(Date.parse(body.due_at))) {
      throw createError(400, "due_at must be a valid date and time");
    }

    dueAt = new Date(body.due_at);
    if (dueAt.getTime() <= Date.now()) {
      throw createError(400, "due_at must be in the future");
    }
  }

  // --------------------------------------------------
  // Questions
  // --------------------------------------------------

  const questions = body.questions.map((question, questionIndex) => {
    const questionNumber = questionIndex + 1;

    const prompt =
      typeof question?.prompt === "string"
        ? question.prompt.trim()
        : "";

    if (prompt.length < 10 || prompt.length > 5000) {
      throw createError(
        400,
        `Question ${questionNumber} must have a prompt between 10 and 5000 characters`
      );
    }

    // ==================================================
    // MCQ / LESSON QUIZ
    // ==================================================

    if (purpose === "lesson_quiz") {
      if (
        !Array.isArray(question?.options) ||
        question.options.length < MIN_OPTION_COUNT ||
        question.options.length > MAX_OPTION_COUNT
      ) {
        throw createError(
          400,
          `Question ${questionNumber} must have between ${MIN_OPTION_COUNT} and ${MAX_OPTION_COUNT} options`
        );
      }

      const options = question.options.map((option, optionIndex) => {
        const text =
          typeof option?.text === "string"
            ? option.text.trim()
            : "";

        if (!text || text.length > 1000) {
          throw createError(
            400,
            `Option ${String.fromCharCode(65 + optionIndex)} in question ${questionNumber} is invalid`
          );
        }

        return {
          text,
          isCorrect: option.is_correct === true
        };
      });

      if (
        options.filter((option) => option.isCorrect).length !== 1
      ) {
        throw createError(
          400,
          `Question ${questionNumber} must have exactly one correct option`
        );
      }

      const normalizedOptions = options.map((option) => option.text.toLowerCase());
      if (new Set(normalizedOptions).size !== normalizedOptions.length) {
        throw createError(
          400,
          `Question ${questionNumber} options must be unique`
        );
      }

      const explanation =
        question.explanation === undefined || question.explanation === null
          ? ""
          : typeof question.explanation === "string"
            ? question.explanation.trim()
            : null;
      if (explanation === null || explanation.length > 2000) {
        throw createError(
          400,
          `Question ${questionNumber} explanation must be a string of at most 2000 characters`
        );
      }

      let skillId = null;

      if (
        question.skill_id !== undefined &&
        question.skill_id !== null
      ) {
        skillId = positiveId(
          question.skill_id,
          `Question ${questionNumber} skill_id`
        );
      }

      return {
        prompt,
        skillId,
        explanation,
        options
      };
    }

    // ==================================================
    // WRITING ASSIGNMENT
    // ==================================================

    if (purpose === "assignment") {
      let skillId = null;

      if (
        question.skill_id !== undefined &&
        question.skill_id !== null
      ) {
        skillId = positiveId(
          question.skill_id,
          `Question ${questionNumber} skill_id`
        );
      }

      return {
        prompt,
        skillId,
        options: []
      };
    }
  });

  return {
    title,
    purpose,
    responseMode,
    isFinal,
    courseId: positiveId(body.course_id, "course_id"),
    lessonId: positiveId(body.lesson_id, "lesson_id"),
    timeLimit,
    maxAttempts,
    passingPercent,
    dueAt,
    questions
  };
}



function validateAnswers(answers) {
  if (!Array.isArray(answers)) {
    throw createError(400, "answers must be an array");
  }

  const seenQuestions = new Set();

  return answers.map((answer, index) => {
    const attemptQuestionId = positiveId(
      answer?.attempt_question_id ?? answer?.attemptQuestionId,
      `answers[${index}].attempt_question_id`
    );

    if (seenQuestions.has(attemptQuestionId)) {
      throw createError(
        400,
        "An attempt question may only be answered once per request"
      );
    }

    seenQuestions.add(attemptQuestionId);

    // --------------------------------------------------
    // Writing / essay
    // --------------------------------------------------
    if (answer?.text !== undefined) {
      if (typeof answer.text !== "string") {
        throw createError(
          400,
          `answers[${index}].text must be a string`
        );
      }

      return {
        attemptQuestionId,
        text: answer.text
      };
    }

    // --------------------------------------------------
    // MCQ
    // --------------------------------------------------
    const selectedOptionId = positiveId(
      answer?.selected_option_id ?? answer?.selectedOptionId,
      `answers[${index}].selected_option_id`
    );

    return {
      attemptQuestionId,
      selectedOptionId
    };
  });
}

module.exports = {
  MAX_QUESTIONS,
  MIN_OPTION_COUNT,
  MAX_OPTION_COUNT,
  positiveId,
  validateAssessmentInput,
  validateAnswers
};
