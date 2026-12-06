const { test } = require("node:test");
const assert = require("node:assert/strict");
const courseModel = require("../src/models/Course/courseModels");
const courseService = require("../src/services/Course/courseServices");

const instructor = { id: "10", role: "instructor" };

test("updateLessonMaterialDetails only updates an owned lesson link", async (t) => {
  t.mock.method(courseModel, "findLessonById", async () => ({
    id: "45",
    instructor_id: "10",
  }));
  t.mock.method(courseModel, "findMaterialsByLessonId", async () => [
    { id: "70", material_type: "text" },
  ]);
  const update = t.mock.method(
    courseModel,
    "updateLessonMaterialDetails",
    async (_lessonId, _materialId, data) => data,
  );

  const result = await courseService.updateLessonMaterialDetails(
    "45",
    "70",
    {
      title: "Reference",
      resource_url: "https://example.com/reference",
      text_content: "Reference material",
    },
    instructor,
  );

  assert.equal(result.title, "Reference");
  assert.equal(update.mock.calls[0].arguments[3], instructor.id);
});

test("updateLessonMaterialDetails rejects invalid URLs before updating", async (t) => {
  t.mock.method(courseModel, "findLessonById", async () => ({
    id: "45",
    instructor_id: "10",
  }));
  const update = t.mock.method(courseModel, "updateLessonMaterialDetails");

  await assert.rejects(
    courseService.updateLessonMaterialDetails(
      "45",
      "70",
      {
        title: "Invalid link",
        resource_url: "javascript:alert(1)",
        text_content: "Not a valid external resource",
      },
      instructor,
    ),
    { statusCode: 400 },
  );
  assert.equal(update.mock.callCount(), 0);
});

test("updateLessonMaterialPosition checks ownership and delegates the new position", async (t) => {
  t.mock.method(courseModel, "findLessonById", async () => ({
    id: "45",
    instructor_id: "10",
  }));
  const reorder = t.mock.method(
    courseModel,
    "reorderLessonMaterialPosition",
    async () => ({ id: "70", position: 2 }),
  );

  const result = await courseService.updateLessonMaterialPosition(
    "45",
    "70",
    { position: 2 },
    instructor,
  );

  assert.deepEqual(result, { id: "70", position: 2 });
  assert.deepEqual(reorder.mock.calls[0].arguments, ["45", "70", 2, "10"]);
});

test("deleteLessonMaterial rejects material deletion outside instructor-owned lesson", async (t) => {
  t.mock.method(courseModel, "findLessonById", async () => ({
    id: "45",
    instructor_id: "20",
  }));
  const remove = t.mock.method(courseModel, "deleteLessonMaterial");

  await assert.rejects(
    courseService.deleteLessonMaterial("45", "70", instructor),
    { statusCode: 403 },
  );
  assert.equal(remove.mock.callCount(), 0);
});
