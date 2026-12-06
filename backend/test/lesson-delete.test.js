const { test } = require("node:test");
const assert = require("node:assert/strict");
const courseModel = require("../src/models/Course/courseModels");
const courseService = require("../src/services/Course/courseServices");

const instructor = { id: "10", role: "instructor" };

test("deleteLesson deletes the lesson using its course and instructor IDs", async (t) => {
  t.mock.method(courseModel, "findCourseById", async () => ({
    id: "20",
    instructor_id: "10",
  }));
  t.mock.method(courseModel, "findLessonById", async () => ({
    id: "45",
    course_id: "20",
  }));
  const remove = t.mock.method(
    courseModel,
    "deleteLesson",
    async () => ({ id: "45" }),
  );

  const result = await courseService.deleteLesson("20", "45", instructor);

  assert.deepEqual(result, { message: "Lesson deleted successfully" });
  assert.deepEqual(remove.mock.calls[0].arguments, ["20", "45", "10"]);
});

test("deleteLesson returns 404 when the lesson is not in the specified course", async (t) => {
  t.mock.method(courseModel, "findCourseById", async () => ({
    id: "20",
    instructor_id: "10",
  }));
  t.mock.method(courseModel, "findLessonById", async () => ({
    id: "45",
    course_id: "21",
  }));
  const remove = t.mock.method(courseModel, "deleteLesson");

  await assert.rejects(
    courseService.deleteLesson("20", "45", instructor),
    { statusCode: 404 },
  );
  assert.equal(remove.mock.callCount(), 0);
});
