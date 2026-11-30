const { test } = require("node:test");
const assert = require("node:assert/strict");
const pool = require("../src/db");
const quizAttemptService = require("../src/services/Assessment/quizAttemptService");

test("instructor assessment listing includes published platform courses and own courses", async (t) => {
  const rows = [{ id: "5", course_id: "12" }];
  const query = t.mock.method(pool, "query", async () => ({ rows }));

  const result = await quizAttemptService.listAvailableAssessments("10", "instructor");

  assert.deepEqual(result, rows);
  assert.match(query.mock.calls[0].arguments[0], /courses\.status = 'published'/);
  assert.match(query.mock.calls[0].arguments[0], /lessons\.status = 'published'/);
  assert.match(query.mock.calls[0].arguments[0], /courses\.instructor_id = \$1/);
  assert.doesNotMatch(query.mock.calls[0].arguments[0], /JOIN enrollments/);
  assert.deepEqual(query.mock.calls[0].arguments[1], ["10"]);
});

test("learner assessment listing remains restricted to active enrollments", async (t) => {
  const query = t.mock.method(pool, "query", async () => ({ rows: [] }));

  await quizAttemptService.listAvailableAssessments("20", "learner");

  assert.match(query.mock.calls[0].arguments[0], /JOIN enrollments/);
  assert.match(query.mock.calls[0].arguments[0], /enrollments\.status = 'active'/);
  assert.deepEqual(query.mock.calls[0].arguments[1], ["20"]);
});
