const { test } = require("node:test");
const assert = require("node:assert/strict");
const pool = require("../src/db");
const courseModel = require("../src/models/Course/courseModels");
const courseService = require("../src/services/Course/courseServices");

const instructor = { id: "10", role: "instructor" };

test("updateChapterPosition reorders a chapter belonging to the instructor", async (t) => {
  t.mock.method(courseModel, "findCourseByChapterId", async () => ({
    id: "20",
    instructor_id: "10",
  }));
  const reorder = t.mock.method(
    courseModel,
    "reorderChapterPosition",
    async (chapterId, courseId, position) => ({
      id: chapterId,
      course_id: courseId,
      position,
    }),
  );

  const result = await courseService.updateChapterPosition(
    "30",
    { position: 2 },
    instructor,
  );

  assert.deepEqual(result, { id: "30", course_id: "20", position: 2 });
  assert.deepEqual(reorder.mock.calls[0].arguments, ["30", "20", 2]);
});

test("updateLessonPosition reorders a lesson within its chapter", async (t) => {
  t.mock.method(courseModel, "findLessonById", async () => ({
    id: "40",
    chapter_id: "30",
    instructor_id: "10",
  }));
  const reorder = t.mock.method(
    courseModel,
    "reorderLessonPosition",
    async (lessonId, chapterId, position) => ({
      id: lessonId,
      chapter_id: chapterId,
      position,
    }),
  );

  const result = await courseService.updateLessonPosition(
    "40",
    { position: 1 },
    instructor,
  );

  assert.deepEqual(result, { id: "40", chapter_id: "30", position: 1 });
  assert.deepEqual(reorder.mock.calls[0].arguments, ["40", "30", 1]);
});

test("position updates reject invalid positions before querying", async (t) => {
  const chapterLookup = t.mock.method(courseModel, "findCourseByChapterId");
  const lessonLookup = t.mock.method(courseModel, "findLessonById");

  for (const body of [
    {},
    { position: 0 },
    { position: 1.5 },
    { position: "2" },
    { position: 2, chapter_id: "31" },
  ]) {
    await assert.rejects(
      courseService.updateChapterPosition("30", body, instructor),
      { statusCode: 400 },
    );
    await assert.rejects(
      courseService.updateLessonPosition("40", body, instructor),
      { statusCode: 400 },
    );
  }

  assert.equal(chapterLookup.mock.callCount(), 0);
  assert.equal(lessonLookup.mock.callCount(), 0);
});

test("position updates reject another instructor without writing", async (t) => {
  t.mock.method(courseModel, "findCourseByChapterId", async () => ({
    id: "20",
    instructor_id: "99",
  }));
  t.mock.method(courseModel, "findLessonById", async () => ({
    id: "40",
    chapter_id: "30",
    instructor_id: "99",
  }));
  const reorderChapter = t.mock.method(courseModel, "reorderChapterPosition");
  const reorderLesson = t.mock.method(courseModel, "reorderLessonPosition");

  await assert.rejects(
    courseService.updateChapterPosition("30", { position: 1 }, instructor),
    { statusCode: 403 },
  );
  await assert.rejects(
    courseService.updateLessonPosition("40", { position: 1 }, instructor),
    { statusCode: 403 },
  );
  assert.equal(reorderChapter.mock.callCount(), 0);
  assert.equal(reorderLesson.mock.callCount(), 0);
});

test("chapter reorder updates every position safely when items cross", async (t) => {
  const positions = new Map([
    ["1", 1],
    ["2", 2],
    ["3", 3],
  ]);
  const client = {
    async query(sql, values = []) {
      if (sql === "BEGIN" || sql === "COMMIT" || sql === "ROLLBACK") {
        return { rows: [] };
      }
      if (sql.includes("SELECT id, position")) {
        return {
          rows: [...positions]
            .map(([id, position]) => ({ id, position }))
            .sort((left, right) => left.position - right.position),
        };
      }
      if (sql.includes("SET position = -position")) {
        for (const [id, position] of positions) positions.set(id, -position);
        return { rows: [] };
      }
      if (sql.includes("SET position = $1")) {
        positions.set(values[1], values[0]);
        return { rows: [] };
      }
      if (sql.includes("SELECT * FROM chapters")) {
        return { rows: [{ id: values[0], position: positions.get(values[0]) }] };
      }
      return { rows: [] };
    },
    release() {},
  };
  t.mock.method(pool, "connect", async () => client);

  const result = await courseModel.reorderChapterPosition("1", "20", 3);

  assert.deepEqual(
    [...positions].sort((left, right) => left[1] - right[1]),
    [["2", 1], ["3", 2], ["1", 3]],
  );
  assert.deepEqual(result, { id: "1", position: 3 });
});
