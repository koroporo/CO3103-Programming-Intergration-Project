const courseModel = require("../../models/Course/courseModels");

//notification
const notificationService = require("../Notification/notificationService");

const {
  createError,
  validateBody,
  positiveInteger,
  validateCourse,
  validateCourseUpdate,
  validateChapter,
  validateLesson,
  validateLessonUpdate,
  validateMaterial,
  assertCourseOwner,
} = require("../../utils/courseUltils");

const SKILLS = ["listening", "reading", "writing", "speaking"];

function parsePositiveInteger(value, defaultValue) {
  if (value === undefined) {
    return defaultValue;
  }

  if (typeof value !== "string" || !/^[1-9]\d*$/.test(value)) {
    const error = new Error("Page and limit must be positive integers");
    error.statusCode = 400;
    throw error;
  }

  const parsedValue = Number(value);

  if (!Number.isSafeInteger(parsedValue)) {
    const error = new Error("Page and limit must be safe integers");
    error.statusCode = 400;
    throw error;
  }

  return parsedValue;
}

function parseSkill(value) {
  if (value === undefined || value === "") {
    return null;
  }

  if (typeof value !== "string" || !SKILLS.includes(value.toLowerCase())) {
    const error = new Error(`Skill must be one of: ${SKILLS.join(", ")}`);
    error.statusCode = 400;
    throw error;
  }

  return value.toLowerCase();
}
 
function parseBand(value) {
    if (value === undefined || value === "") {
        return null;
    }

    if (typeof value !== "string" || !/^\d(\.\d)?$/.test(value)) {
        const error = new Error("Band must be a number such as 6 or 6.5");
        error.statusCode = 400;
        throw error;
    }

    const band = Number(value);

    if (band < 3 || band > 9 || (band * 2) % 1 !== 0) {
        const error = new Error("Band must be between 3.0 and 9.0 in steps of 0.5");
        error.statusCode = 400;
        throw error;
    }

    return band;
}

async function searchCourses({ search, skill, band, page: pageValue, limit: limitValue }) {
    if (typeof search !== "string") {
        const error = new Error("The search query must be a single string");
        error.statusCode = 400;
        throw error;
    }

  const normalizedSearchTerm = search.trim();

  if (normalizedSearchTerm.length > 100) {
    const error = new Error("Search term must be 100 characters or fewer");
    error.statusCode = 400;
    throw error;
  }

  const page = parsePositiveInteger(pageValue, 1);
  const limit = parsePositiveInteger(limitValue, 20);

  if (limit > 50) {
    const error = new Error("Limit must not exceed 50");
    error.statusCode = 400;
    throw error;
  }

    if ((page - 1) * limit > Number.MAX_SAFE_INTEGER) {
        const error = new Error("The requested page is too large");
        error.statusCode = 400;
        throw error;
    }
    const parsedSkill = parseSkill(skill);
    const parsedBand = parseBand(band);
    if (parsedBand != null && !parsedSkill) {
        const error = new Error("Band requires a skill");
        error.statusCode = 400;
        throw error;
    }
    const result = await courseModel.searchPublishedCourses({
        searchTerm: normalizedSearchTerm,
        skill: parsedSkill,
        minBand: parsedBand,
        maxBand: parsedBand,
        page,
        limit
    });

  return {
    ...result,
    page,
    limit,
  };
}

async function createCourse(body, user) {
  // bước 1 kiểm tra và lấy các metric được phép từ body.
  const data = validateCourse(body);

  // bước 2 category phải tồn tại trước khi tạo course thuộc category đó
  const category = await courseModel.findCategoryById(data.category_id);
  if (!category) {
    throw createError(404, "Category not found");
  }

  // bước 3 chủ khóa học lấy từ tài khoản đã xác thực, không lấy từ body.
  const createdCourse = await courseModel.createCourse(data, user.id);
  return createdCourse;
}

async function updateCourse(id, body, user) {
  const courseId = positiveId(id, "course_id");
  const data = validateCourseUpdate(body);
  const course = await courseModel.findCourseById(courseId);

  if (!course) {
    throw createError(404, "Course not found");
  }
  if (String(course.instructor_id) !== String(user.id)) {
    throw createError(403, "You can only edit your own course");
  }

  if (data.category_id !== undefined) {
    const category = await courseModel.findCategoryById(data.category_id);
    if (!category) {
      throw createError(404, "Category not found");
    }
  }

  const updatedCourse = await courseModel.updateCourse(
    data,
    courseId,
    user.id,
  );
  if (!updatedCourse) {
    throw createError(404, "Course not found");
  }

  return updatedCourse;
}

async function createChapter(body, user) {
  const data = validateChapter(body);

  // tìm course cha rồi kiểm tra giảng viên đang gọi API có sở hữu nó không.
  const course = await courseModel.findCourseById(data.course_id);
  assertCourseOwner(course, user);

  const createdChapter = await courseModel.createChapter(data);
  return createdChapter;
}

async function createLesson(body, user) {
  const data = validateLesson(body);

  const course =
    await courseModel.findCourseByChapterId(data.chapter_id);

  assertCourseOwner(course, user);

  const lessonData = {
    chapter_id: data.chapter_id,
    title: data.title,
    is_required: true,
    required_watch_percentage: 80,
  };

  const createdLesson =
    await courseModel.createLesson(lessonData);

  // Notify learners enrolled in this course
  const learners =
    await courseModel.findEnrolledLearners(course.id);

  for (const learner of learners) {
    await notificationService.createSystem({
      recipient_id: learner.id,
      notification_type: "new_content",
      course_id: course.id,
      lesson_id: createdLesson.id,
      title: "New lesson available",
      body: `A new lesson "${createdLesson.title}" has been added to your course.`,
      dedupe_key: `lesson-${createdLesson.id}-new-content`,
    });
  }

  return createdLesson;
}

async function getOwnedLesson(id, user) {
  const lessonId = positiveId(id, "lesson_id");
  const lesson = await courseModel.findLessonById(lessonId);

  if (!lesson) {
    throw createError(404, "Lesson not found");
  }
  if (String(lesson.instructor_id) !== String(user.id)) {
    throw createError(403, "You can only edit lessons in your own courses");
  }

  return { lessonId, lesson };
}

async function updateLesson(id, body, user) {
  const data = validateLessonUpdate(body);
  const { lessonId } = await getOwnedLesson(id, user);

  const updatedLesson = await courseModel.updateLesson(
    data,
    lessonId,
    user.id,
  );
  if (!updatedLesson) {
    throw createError(404, "Lesson not found");
  }

  return updatedLesson;
}

function validatePositionUpdate(body) {
  validateBody(body);
  const unsupportedFields = Object.keys(body).filter(
    (field) => field !== "position",
  );
  if (unsupportedFields.length > 0) {
    throw createError(
      400,
      `Unsupported position field(s): ${unsupportedFields.join(", ")}`,
    );
  }

  return positiveInteger(body.position, "position");
}

async function updateChapterPosition(id, body, user) {
  const chapterId = positiveId(id, "chapter_id");
  const position = validatePositionUpdate(body);
  const course = await courseModel.findCourseByChapterId(chapterId);

  if (!course) {
    throw createError(404, "Chapter not found");
  }
  if (String(course.instructor_id) !== String(user.id)) {
    throw createError(403, "You can only reorder chapters in your own courses");
  }

  const updatedChapter = await courseModel.reorderChapterPosition(
    chapterId,
    course.id,
    position,
  );
  if (!updatedChapter) {
    throw createError(404, "Chapter not found");
  }

  return updatedChapter;
}

async function updateLessonPosition(id, body, user) {
  const position = validatePositionUpdate(body);
  const { lessonId, lesson } = await getOwnedLesson(id, user);
  const updatedLesson = await courseModel.reorderLessonPosition(
    lessonId,
    lesson.chapter_id,
    position,
  );
  if (!updatedLesson) {
    throw createError(404, "Lesson not found");
  }

  return updatedLesson;
}

function validateVideoDetails(durationValue, file) {
  const duration =
    typeof durationValue === "string" && /^\d+$/.test(durationValue)
      ? Number(durationValue)
      : durationValue;
  if (
    !Number.isSafeInteger(duration) ||
    duration < 1 ||
    duration > 2147483647
  ) {
    throw createError(400, "Video duration must be a positive whole number");
  }
  if (!file?.filename || !file.mimetype?.startsWith("video/")) {
    throw createError(400, "A valid video file is required");
  }

  return {
    video_url: `uploads/materials/${file.filename}`,
    duration_seconds: duration,
  };
}

async function createLessonVideo(id, durationValue, file, user) {
  const { lessonId } = await getOwnedLesson(id, user);
  const data = validateVideoDetails(durationValue, file);
  const existingVideo = await courseModel.findVideoByLessonId(lessonId);

  if (existingVideo) {
    throw createError(409, "This lesson already has a video");
  }

  const video = await courseModel.createLessonVideo(
    data,
    lessonId,
    user.id,
  );
  if (!video) {
    throw createError(404, "Lesson not found");
  }

  return video;
}

async function updateLessonVideo(id, durationValue, file, user) {
  const { lessonId } = await getOwnedLesson(id, user);
  const data = validateVideoDetails(durationValue, file);
  const video = await courseModel.updateLessonVideo(
    data,
    lessonId,
    user.id,
  );
  if (!video) {
    throw createError(404, "Lesson not found");
  }

  return video;
}

async function updateLessonMaterial(id, materialId, file, user) {
  const { lessonId } = await getOwnedLesson(id, user);
  const validMaterialId = positiveId(materialId, "material_id");

  if (!file?.filename) {
    throw createError(400, "Material file is required");
  }

  const materials = await courseModel.findMaterialsByLessonId(lessonId);
  if (!materials.some((material) => String(material.id) === validMaterialId)) {
    throw createError(404, "Lesson material not found");
  }

  const material = await courseModel.updateLessonMaterial(
    lessonId,
    validMaterialId,
    file,
    user.id,
  );
  if (!material) {
    throw createError(404, "Lesson material not found");
  }

  return material;
}

async function updateLessonMaterialDetails(id, materialId, body, user) {
  const { lessonId } = await getOwnedLesson(id, user);
  const validMaterialId = positiveId(materialId, "material_id");
  validateBody(body);
  const supportedFields = ["title", "resource_url", "text_content"];
  const unsupportedFields = Object.keys(body).filter(
    (field) => !supportedFields.includes(field),
  );
  if (unsupportedFields.length > 0) {
    throw createError(
      400,
      `Unsupported material field(s): ${unsupportedFields.join(", ")}`,
    );
  }

  const materialData = validateMaterial({
    ...body,
    lesson_id: lessonId,
    material_type: "text",
    position: 1,
  });
  if (!materialData.resource_url) {
    throw createError(400, "resource_url is required");
  }
  let resourceUrl;
  try {
    resourceUrl = new URL(materialData.resource_url);
  } catch {
    throw createError(400, "resource_url must be an HTTP(S) URL");
  }
  if (
    !["http:", "https:"].includes(resourceUrl.protocol) ||
    !resourceUrl.hostname
  ) {
    throw createError(400, "resource_url must be an HTTP(S) URL");
  }

  const materials = await courseModel.findMaterialsByLessonId(lessonId);
  if (
    !materials.some(
      (material) =>
        String(material.id) === validMaterialId &&
        material.material_type === "text",
    )
  ) {
    throw createError(404, "Lesson link not found");
  }

  const material = await courseModel.updateLessonMaterialDetails(
    lessonId,
    validMaterialId,
    materialData,
    user.id,
  );
  if (!material) {
    throw createError(404, "Lesson link not found");
  }
  return material;
}

async function deleteLessonMaterial(id, materialId, user) {
  const { lessonId } = await getOwnedLesson(id, user);
  const validMaterialId = positiveId(materialId, "material_id");
  const material = await courseModel.deleteLessonMaterial(
    lessonId,
    validMaterialId,
    user.id,
  );
  if (!material) {
    throw createError(404, "Lesson material not found");
  }
  return material;
}

async function updateLessonMaterialPosition(id, materialId, body, user) {
  const position = validatePositionUpdate(body);
  const { lessonId } = await getOwnedLesson(id, user);
  const validMaterialId = positiveId(materialId, "material_id");
  const material = await courseModel.reorderLessonMaterialPosition(
    lessonId,
    validMaterialId,
    position,
    user.id,
  );
  if (!material) {
    throw createError(404, "Lesson material not found");
  }
  return material;
}

async function createMaterial(body, user) {
  const data = validateMaterial(body);

  const course = await courseModel.findCourseByLessonId(data.lesson_id);
  assertCourseOwner(course, user);

  const createdMaterial = await courseModel.createMaterial(data);
  return createdMaterial;
}


// GET course

const { positiveId } = require("../../utils/courseUtils");

async function getCourse(id) {
  const courseId = positiveId(id, "course_id");
  const course = await courseModel.findCourseById(courseId);

  if (!course) {
    throw createError(404, "Course not found");
  }

  return course;
}

async function getCoursesByUserId(id) {
  const userId = positiveId(id, "user_id");
  return courseModel.findCoursesByUserId(userId);
}

async function getChapters(id) {
  const courseId = positiveId(id, "course_id");
  const course = await courseModel.findCourseById(courseId);

  if (!course) {
    throw createError(404, "Course not found");
  }

  return courseModel.findChaptersByCourseId(courseId);
}

async function getChapter(id) {
  const chapterId = positiveId(id, "chapter_id");
  const chapter = await courseModel.findChapterById(chapterId);

  if (!chapter) {
    throw createError(404, "Chapter not found");
  }

  return chapter;
}

async function getLessons(id) {
  const chapterId = positiveId(id, "chapter_id");
  const chapter = await courseModel.findChapterById(chapterId);

  if (!chapter) {
    throw createError(404, "Chapter not found");
  }

  return courseModel.findLessonsByChapterId(chapterId);
}

async function getLesson(id) {
  const lessonId = positiveId(id, "lesson_id");
  const lesson = await courseModel.findLessonById(lessonId);

  if (!lesson) {
    throw createError(404, "Lesson not found");
  }

  return lesson;
}

async function getMaterials(id) {
  const lessonId = positiveId(id, "lesson_id");
  const lesson = await courseModel.findLessonById(lessonId);

  if (!lesson) {
    throw createError(404, "Lesson not found");
  }

  return courseModel.findMaterialsByLessonId(lessonId);
}

async function getMaterial(id) {
  const materialId = positiveId(id, "material_id");
  const material = await courseModel.findMaterialById(materialId);

  if (!material) {
    throw createError(404, "Material not found");
  }

  return material;
}

async function getLessonContent(courseId, id, user) {
  const validCourseId = positiveId(courseId, "course_id");
  const lessonId = positiveId(id, "lesson_id");

  const lesson = await courseModel.findLessonByIdAndCourseId(
    lessonId,
    validCourseId,
  );

  if (!lesson) {
    throw createError(
      404,
      "Lesson not found in the specified course",
    );
  }
  if (
    user?.role === "instructor" &&
    String(lesson.instructor_id) !== String(user.id) &&
    (lesson.course_status !== "published" || lesson.status !== "published")
  ) {
    throw createError(404, "Lesson not found in the specified course");
  }

  const [video, materials, writingAssignments] = await Promise.all([
    courseModel.findVideoByLessonId(lessonId),
    courseModel.findMaterialsByLessonId(lessonId),
    courseModel.findWritingAssignmentsByLessonId(lessonId),
  ]);

  return {
    ...lesson,
    video,
    materials,
    writingAssignments,
  };
}
module.exports = {
  getCourse,
  getCoursesByUserId,
  getChapters,
  getChapter,
  getLessons,
  getLesson,
  getMaterials,
  getMaterial,
  searchCourses,
  createCourse,
  updateCourse,
  createChapter,
  createLesson,
  updateLesson,
  updateChapterPosition,
  updateLessonPosition,
  createLessonVideo,
  updateLessonVideo,
  updateLessonMaterial,
  updateLessonMaterialDetails,
  deleteLessonMaterial,
  updateLessonMaterialPosition,
  createMaterial,
  getLessonContent,
};
