const { test } = require("node:test");
const assert = require("node:assert/strict");
const pool = require("../src/db");
const { validateAssessmentInput } = require("../src/services/Assessment/quizAttemptValidation");
const {
  createAssessment,
  getAttemptResult
} = require("../src/services/Assessment/quizAttemptService");

function validQuizAssessment(options = [
  { text: "Choice A", is_correct: true },
  { text: "Choice B", is_correct: false },
  { text: "Choice C", is_correct: false },
  { text: "Choice D", is_correct: false }
], questionOverrides = {}) {
  return {
    title: "Quiz assessment",
    course_id: 1,
    lesson_id: 2,
    purpose: "lesson_quiz",
    response_mode: "quiz",
    time_limit_seconds: 1800,
    max_attempts: 3,
    passing_percent: 70,
    questions: [{
      prompt: "Choose the best answer for this question.",
      ...questionOverrides,
      options
    }]
  };
}

function validWritingAssessment(overrides = {}) {
  return {
    title: "Writing assessment",
    course_id: 1,
    lesson_id: 2,
    purpose: "assignment",
    response_mode: "file",
    time_limit_seconds: 3600,
    max_attempts: 3,
    passing_percent: 70,
    questions: [{ prompt: "Describe a place you would like to visit." }],
    ...overrides
  };
}

test("assessment validation preserves an optional future due date", () => {
  const dueAt = new Date(Date.now() + 60_000).toISOString();

  const assessment = validateAssessmentInput(
    validWritingAssessment({ due_at: dueAt })
  );

  assert.equal(assessment.dueAt.toISOString(), dueAt);
});

test("assessment validation rejects invalid and past due dates", () => {
  assert.throws(
    () => validateAssessmentInput(validWritingAssessment({ due_at: "not-a-date" })),
    { statusCode: 400 }
  );
  assert.throws(
    () => validateAssessmentInput(validWritingAssessment({ due_at: new Date(0).toISOString() })),
    { statusCode: 400 }
  );
});

test("assessment validation leaves due date unset when omitted", () => {
  const assessment = validateAssessmentInput(validWritingAssessment());

  assert.equal(assessment.dueAt, null);
});

test("quiz validation accepts 2–6 unique options and one correct answer", () => {
  for (const optionCount of [2, 6]) {
    const options = Array.from({ length: optionCount }, (_, index) => ({
      text: `Choice ${String.fromCharCode(65 + index)}`,
      is_correct: index === 0
    }));

    assert.equal(
      validateAssessmentInput(validQuizAssessment(options)).questions[0].options.length,
      optionCount
    );
  }

  for (const optionCount of [1, 7]) {
    const options = Array.from({ length: optionCount }, (_, index) => ({
      text: `Choice ${index}`,
      is_correct: index === 0
    }));
    assert.throws(() => validateAssessmentInput(validQuizAssessment(options)), {
      statusCode: 400
    });
  }
});

test("quiz validation rejects duplicate choices and requires one correct answer", () => {
  assert.throws(
    () => validateAssessmentInput(validQuizAssessment([
      { text: "Same choice", is_correct: true },
      { text: " same choice ", is_correct: false }
    ])),
    { statusCode: 400 }
  );
  assert.throws(
    () => validateAssessmentInput(validQuizAssessment([
      { text: "Choice A", is_correct: false },
      { text: "Choice B", is_correct: false }
    ])),
    { statusCode: 400 }
  );
});

test("assessment creation persists the validated due date", async (t) => {
  const statements = [];
  const client = {
    async query(sql, values = []) {
      statements.push({ sql, values });
      if (sql.includes("SELECT lessons.id")) {
        return {
          rows: [{ id: 2, course_id: 1, instructor_id: 10, status: "published" }]
        };
      }
      if (sql.includes("INSERT INTO question_banks")) {
        return { rows: [{ id: 8 }] };
      }
      if (sql.includes("INSERT INTO assessments")) {
        return { rows: [{ id: 9 }] };
      }
      if (sql.includes("INSERT INTO questions")) {
        return { rows: [{ id: 10 }] };
      }
      return { rows: [] };
    },
    release() {}
  };
  t.mock.method(pool, "connect", async () => client);
  const dueAt = new Date(Date.now() + 60_000).toISOString();

  await createAssessment(
    validWritingAssessment({ due_at: dueAt }),
    { id: 10 }
  );

  const insert = statements.find(({ sql }) => sql.includes("INSERT INTO assessments"));
  assert.match(insert.sql, /due_at/);
  assert.equal(insert.values[11].toISOString(), dueAt);
});

test("quiz creation stores the explanation and all configured options", async (t) => {
  const statements = [];
  let nextOptionId = 100;
  const client = {
    async query(sql, values = []) {
      statements.push({ sql, values });
      if (sql.includes("SELECT lessons.id")) {
        return {
          rows: [{ id: 2, course_id: 1, instructor_id: 10, status: "published" }]
        };
      }
      if (sql.includes("INSERT INTO question_banks")) {
        return { rows: [{ id: 8 }] };
      }
      if (sql.includes("INSERT INTO assessments")) {
        return { rows: [{ id: 9 }] };
      }
      if (sql.includes("INSERT INTO questions")) {
        return { rows: [{ id: 10 }] };
      }
      if (sql.includes("INSERT INTO question_options")) {
        return { rows: [{ id: nextOptionId++ }] };
      }
      return { rows: [] };
    },
    release() {}
  };
  t.mock.method(pool, "connect", async () => client);
  const options = [
    { text: "Choice A", is_correct: true },
    { text: "Choice B", is_correct: false }
  ];

  await createAssessment(
    validQuizAssessment(options, {
      explanation: "The first choice is supported by the passage."
    }),
    { id: 10 }
  );

  const optionInserts = statements.filter(({ sql }) => sql.includes("INSERT INTO question_options"));
  const answerKeyUpdate = statements.find(({ sql }) => sql.includes("UPDATE questions"));
  assert.equal(optionInserts.length, 2);
  assert.equal(JSON.parse(answerKeyUpdate.values[1]).explanation, "The first choice is supported by the passage.");
});

test("quiz results recognize snake-case correct option snapshots", async (t) => {
  const client = {
    async query(sql) {
      if (sql.includes("FROM assessment_attempts aa")) {
        return {
          rows: [{
            id: 15,
            assessment_id: 9,
            learner_id: 5,
            attempt_number: 1,
            status: "submitted",
            score: 1,
            is_passed: true,
            passing_percent_snapshot: 70,
            title: "Quiz assessment",
            purpose: "lesson_quiz",
            response_mode: "quiz"
          }]
        };
      }
      if (sql.includes("SUM(aq.max_points)")) {
        return { rows: [{ max_points: 1 }] };
      }
      if (sql.includes("aq.answer_key_snapshot")) {
        return {
          rows: [{
            id: 20,
            position: 1,
            question_snapshot: JSON.stringify({
              prompt: "Choose the best answer for this question.",
              question_type: "multiple_choice",
              options: [{ id: "100", text: "Choice A" }],
              explanation: "Choice A is correct."
            }),
            answer_key_snapshot: JSON.stringify({
              correct_option_id: "100"
            }),
            answer_payload: JSON.stringify({
              selected_option_id: "100"
            }),
            awarded_points: 1,
            feedback: null
          }]
        };
      }
      return { rows: [] };
    },
    release() {}
  };
  t.mock.method(pool, "connect", async () => client);

  const result = await getAttemptResult(15, 5);

  assert.equal(result.questions[0].is_correct, true);
  assert.equal(result.questions[0].explanation, "Choice A is correct.");
});
