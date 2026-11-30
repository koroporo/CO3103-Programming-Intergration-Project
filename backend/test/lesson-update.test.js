const { test } = require("node:test");
const assert = require("node:assert/strict");
const courseModel = require("../src/models/Course/courseModels");
const courseService = require("../src/services/Course/courseServices");

const instructor = { id: "10", role: "instructor" };
const lesson = { id: "40", instructor_id: "10", status: "draft" };

test("updateLesson changes validated fields for the owning instructor", async (t) => {
  t.mock.method(courseModel, "findLessonById", async () => lesson);
  const update = t.mock.method(
    courseModel,
    "updateLesson",
    async (data) => ({ ...lesson, ...data }),
  );

  const result = await courseService.updateLesson(
    "40",
    { title: " Updated Reading ", lesson_content: "Updated content" },
    instructor,
  );

  assert.equal(result.title, "Updated Reading");
  assert.equal(result.lesson_content, "Updated content");
  assert.deepEqual(update.mock.calls[0].arguments, [
    { title: "Updated Reading", lesson_content: "Updated content" },
    "40",
    "10",
  ]);
});

test("updateLesson rejects edits by a different instructor without writing", async (t) => {
  t.mock.method(courseModel, "findLessonById", async () => ({
    ...lesson,
    instructor_id: "99",
  }));
  const update = t.mock.method(courseModel, "updateLesson");

  await assert.rejects(
    courseService.updateLesson("40", { title: "Updated Reading" }, instructor),
    {
      statusCode: 403,
      message: "You can only edit lessons in your own courses",
    },
  );
  assert.equal(update.mock.callCount(), 0);
});

test("updateLesson rejects unsupported fields before querying the lesson", async (t) => {
  const lookup = t.mock.method(courseModel, "findLessonById");

  await assert.rejects(
    courseService.updateLesson("40", { status: "published" }, instructor),
    { statusCode: 400 },
  );
  assert.equal(lookup.mock.callCount(), 0);
});

test("updateLesson rejects invalid title and content values", async (t) => {
  const lookup = t.mock.method(courseModel, "findLessonById");

  for (const body of [
    { title: " " },
    { title: "x".repeat(251) },
    { lesson_content: 42 },
    {},
  ]) {
    await assert.rejects(
      courseService.updateLesson("40", body, instructor),
      { statusCode: 400 },
    );
  }
  assert.equal(lookup.mock.callCount(), 0);
});

test("getLessonContent allows instructors to view their own draft lessons", async (t) => {
  const draftLesson = {
    ...lesson,
    instructor_id: "10",
    course_status: "draft",
  };
  t.mock.method(courseModel, "findLessonByIdAndCourseId", async () => draftLesson);
  t.mock.method(courseModel, "findVideoByLessonId", async () => null);
  t.mock.method(courseModel, "findMaterialsByLessonId", async () => []);
  t.mock.method(courseModel, "findWritingAssignmentsByLessonId", async () => []);

  const result = await courseService.getLessonContent("7", "40", instructor);

  assert.equal(result.title, draftLesson.title);
});

test("getLessonContent hides another instructor's unpublished lesson", async (t) => {
  t.mock.method(courseModel, "findLessonByIdAndCourseId", async () => ({
    ...lesson,
    instructor_id: "99",
    course_status: "published",
    status: "draft",
  }));
  const getVideo = t.mock.method(courseModel, "findVideoByLessonId");

  await assert.rejects(
    courseService.getLessonContent("7", "40", instructor),
    { statusCode: 404 },
  );
  assert.equal(getVideo.mock.callCount(), 0);
});

test("getLessonContent allows published lessons from other instructors", async (t) => {
  t.mock.method(courseModel, "findLessonByIdAndCourseId", async () => ({
    ...lesson,
    instructor_id: "99",
    course_status: "published",
    status: "published",
  }));
  t.mock.method(courseModel, "findVideoByLessonId", async () => null);
  t.mock.method(courseModel, "findMaterialsByLessonId", async () => []);
  t.mock.method(courseModel, "findWritingAssignmentsByLessonId", async () => []);

  const result = await courseService.getLessonContent("7", "40", instructor);

  assert.equal(result.status, "published");
});

test("updateLessonVideo replaces the owner's video with the uploaded file", async (t) => {
  t.mock.method(courseModel, "findLessonById", async () => lesson);
  const update = t.mock.method(
    courseModel,
    "updateLessonVideo",
    async (data, lessonId) => ({ id: "50", lesson_id: lessonId, ...data }),
  );
  const file = {
    filename: "new-video.mp4",
    mimetype: "video/mp4",
  };

  const result = await courseService.updateLessonVideo(
    "40",
    "125",
    file,
    instructor,
  );

  assert.equal(result.video_url, "uploads/materials/new-video.mp4");
  assert.equal(result.duration_seconds, 125);
  assert.deepEqual(update.mock.calls[0].arguments, [
    {
      video_url: "uploads/materials/new-video.mp4",
      duration_seconds: 125,
    },
    "40",
    "10",
  ]);
});

test("updateLessonVideo rejects invalid media details", async (t) => {
  t.mock.method(courseModel, "findLessonById", async () => lesson);
  const update = t.mock.method(courseModel, "updateLessonVideo");

  await assert.rejects(
    courseService.updateLessonVideo(
      "40",
      "0",
      { filename: "video.mp4", mimetype: "video/mp4" },
      instructor,
    ),
    { statusCode: 400 },
  );
  assert.equal(update.mock.callCount(), 0);
});

test("updateLessonMaterial replaces only a material in the specified lesson", async (t) => {
  t.mock.method(courseModel, "findLessonById", async () => lesson);
  t.mock.method(courseModel, "findMaterialsByLessonId", async () => [
    { id: "60", lesson_id: "40" },
  ]);
  const update = t.mock.method(
    courseModel,
    "updateLessonMaterial",
    async (lessonId, materialId, file) => ({
      id: materialId,
      lesson_id: lessonId,
      title: file.originalname,
    }),
  );

  const result = await courseService.updateLessonMaterial(
    "40",
    "60",
    {
      filename: "updated-slides.pdf",
      originalname: "Updated Slides.pdf",
      mimetype: "application/pdf",
    },
    instructor,
  );

  assert.equal(result.title, "Updated Slides.pdf");
  assert.deepEqual(update.mock.calls[0].arguments, [
    "40",
    "60",
    {
      filename: "updated-slides.pdf",
      originalname: "Updated Slides.pdf",
      mimetype: "application/pdf",
    },
    "10",
  ]);
});
