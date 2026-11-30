const { test } = require("node:test");
const assert = require("node:assert/strict");
const courseModel = require("../src/models/Course/courseModels");
const courseService = require("../src/services/Course/courseServices");

const instructor = { id: "10", role: "instructor" };
const course = { id: "20", instructor_id: "10", status: "draft" };

test("updateCourse changes validated fields for the owning instructor", async (t) => {
  t.mock.method(courseModel, "findCourseById", async () => course);
  const update = t.mock.method(
    courseModel,
    "updateCourse",
    async (data) => ({ ...course, ...data }),
  );
leejnh 
  const result = await courseService.updateCourse(
    "20",
    { title: " Updated IELTS " },
    instructor,
  );

  assert.equal(result.title, "Updated IELTS");
  assert.match(result.slug, /^updated-ielts-/);
  assert.deepEqual(update.mock.calls[0].arguments, [
    { title: "Updated IELTS", slug: result.slug },
    "20",
    "10",
  ]);
});

test("updateCourse rejects edits by a different instructor without writing", async (t) => {
  t.mock.method(courseModel, "findCourseById", async () => ({
    ...course,
    instructor_id: "99",
  }));
  const update = t.mock.method(courseModel, "updateCourse");

  await assert.rejects(
    courseService.updateCourse("20", { title: "Updated IELTS" }, instructor),
    { statusCode: 403, message: "You can only edit your own course" },
  );
  assert.equal(update.mock.callCount(), 0);
});

test("updateCourse rejects unsupported fields before querying the course", async (t) => {
  const lookup = t.mock.method(courseModel, "findCourseById");

  await assert.rejects(
    courseService.updateCourse("20", { status: "published" }, instructor),
    { statusCode: 400 },
  );
  assert.equal(lookup.mock.callCount(), 0);
});

test("updateCourse requires an existing category when changing category", async (t) => {
  t.mock.method(courseModel, "findCourseById", async () => course);
  t.mock.method(courseModel, "findCategoryById", async () => undefined);
  const update = t.mock.method(courseModel, "updateCourse");

  await assert.rejects(
    courseService.updateCourse(
      "20",
      { category_id: "2" },
      instructor,
    ),
    { statusCode: 404, message: "Category not found" },
  );
  assert.equal(update.mock.callCount(), 0);
});
