import assert from "node:assert/strict";
import { test } from "node:test";
import {
  addLessonVideo,
  createLesson,
  createChapter,
  getCourse,
  getCourseApiUrl,
  getCourseAssetUrl,
  getLesson,
  getLessonContent,
  getCourseSyllabus,
  publishLesson,
  reorderChapter,
  reorderLesson,
  updateLesson,
  updateLessonMaterial,
  updateLessonVideo,
  updateCourse,
} from "./instructorCourseManagerService.js";

function jsonResponse(payload, { ok = true, status = 200 } = {}) {
  return {
    ok,
    status,
    json: async () => payload,
  };
}

test("getCourseApiUrl resolves API paths against the configured host", () => {
  assert.equal(
    getCourseApiUrl("/assessments/attempts/history", "https://api.test/"),
    "https://api.test/assessments/attempts/history",
  );
});

test("getCourseAssetUrl resolves relative assets against the configured API host", () => {
  assert.equal(
    getCourseAssetUrl("/uploads/materials/video.mp4", "https://api.test/"),
    "https://api.test/uploads/materials/video.mp4",
  );
  assert.equal(
    getCourseAssetUrl("uploads\\materials\\slides.pdf", "https://api.test"),
    "https://api.test/uploads/materials/slides.pdf",
  );
  assert.equal(
    getCourseAssetUrl("https://cdn.test/video.mp4", "https://api.test"),
    "https://cdn.test/video.mp4",
  );
});

test("getCourse requests the selected course with session credentials", async () => {
  const calls = [];
  const course = { id: 12, title: "IELTS" };

  const result = await getCourse(12, {
    baseUrl: "http://api.test",
    fetchImpl: async (...args) => {
      calls.push(args);
      return jsonResponse(course);
    },
  });

  assert.deepEqual(result, course);
  assert.equal(calls[0][0], "http://api.test/courses/get/12");
  assert.equal(calls[0][1].credentials, "include");
});

test("getCourse unwraps the API response envelope", async () => {
  const course = { id: 12, title: "IELTS" };
  const result = await getCourse(12, {
    fetchImpl: async () => jsonResponse({ message: "ok", data: course }),
  });

  assert.deepEqual(result, course);
});

test("updateCourse sends a credentialed PATCH and surfaces API errors", async () => {
  let request;
  const courseData = { title: "Updated IELTS", description: "Updated" };

  await assert.rejects(
    updateCourse(12, courseData, {
      baseUrl: "http://api.test",
      fetchImpl: async (url, options) => {
        request = { url, options };
        return jsonResponse(
          { message: "You can only edit your own course" },
          { ok: false, status: 403 },
        );
      },
    }),
    /You can only edit your own course/,
  );

  assert.equal(request.url, "http://api.test/courses/12");
  assert.equal(request.options.method, "PATCH");
  assert.equal(request.options.credentials, "include");
  assert.deepEqual(JSON.parse(request.options.body), courseData);
});

test("getLesson unwraps the lesson response envelope", async () => {
  const lesson = { id: 45, title: "Reading", lesson_content: "Practice" };
  const result = await getLesson(45, {
    baseUrl: "http://api.test",
    fetchImpl: async (url, options) => {
      assert.equal(url, "http://api.test/courses/lesson/get/45");
      assert.equal(options.credentials, "include");
      return jsonResponse({ message: "ok", data: lesson });
    },
  });

  assert.deepEqual(result, lesson);
});

test("getLessonContent loads the lesson attachments", async () => {
  const content = {
    id: 45,
    title: "Reading",
    video: { video_url: "uploads/video.mp4" },
    materials: [{ id: 3, title: "Slides" }],
  };
  const result = await getLessonContent(7, 45, {
    baseUrl: "http://api.test",
    fetchImpl: async (url) => {
      assert.equal(url, "http://api.test/courses/7/lesson/45/content");
      return jsonResponse({ data: content });
    },
  });

  assert.deepEqual(result, content);
});

test("updateLesson sends lesson fields through a credentialed PATCH", async () => {
  const lessonData = {
    title: "Updated Reading",
    lesson_content: "Updated lesson text",
  };
  let request;

  await updateLesson(45, lessonData, {
    baseUrl: "http://api.test",
    fetchImpl: async (url, options) => {
      request = { url, options };
      return jsonResponse({ message: "Lesson updated successfully" });
    },
  });

  assert.equal(request.url, "http://api.test/courses/lesson/45");
  assert.equal(request.options.method, "PATCH");
  assert.equal(request.options.credentials, "include");
  assert.deepEqual(JSON.parse(request.options.body), lessonData);
});

test("reorder APIs send the target 1-based position", async () => {
  const calls = [];
  const fetchImpl = async (url, options) => {
    calls.push({ url, options });
    return jsonResponse({ message: "position updated" });
  };

  await reorderChapter(12, 2, {
    baseUrl: "http://api.test",
    fetchImpl,
  });
  await reorderLesson(45, 3, {
    baseUrl: "http://api.test",
    fetchImpl,
  });

  assert.equal(calls[0].url, "http://api.test/courses/chapter/12/position");
  assert.equal(calls[0].options.method, "PATCH");
  assert.equal(calls[0].options.credentials, "include");
  assert.deepEqual(JSON.parse(calls[0].options.body), { position: 2 });
  assert.equal(calls[1].url, "http://api.test/courses/lesson/45/position");
  assert.equal(calls[1].options.method, "PATCH");
  assert.deepEqual(JSON.parse(calls[1].options.body), { position: 3 });
});

test("lesson video APIs upload selected files with their duration", async () => {
  const calls = [];
  const videoFile = new Blob(["video"], { type: "video/mp4" });
  const fetchImpl = async (url, options) => {
    calls.push({ url, options });
    return jsonResponse({ message: "ok" });
  };

  await addLessonVideo(45, videoFile, 30, {
    baseUrl: "http://api.test",
    fetchImpl,
  });
  await updateLessonVideo(45, videoFile, 45, {
    baseUrl: "http://api.test",
    fetchImpl,
  });

  assert.equal(calls[0].url, "http://api.test/courses/lesson/45/video");
  assert.equal(calls[0].options.method, "POST");
  assert.equal(calls[0].options.body.get("duration_seconds"), "30");
  assert.equal(calls[0].options.body.get("video").type, "video/mp4");
  assert.equal(calls[1].options.method, "PATCH");
  assert.equal(calls[1].options.body.get("duration_seconds"), "45");
});

test("updateLessonMaterial uploads the replacement file", async () => {
  const materialFile = new Blob(["slides"], { type: "application/pdf" });
  materialFile.name = "updated-slides.pdf";
  let request;

  await updateLessonMaterial(45, 12, materialFile, {
    baseUrl: "http://api.test",
    fetchImpl: async (url, options) => {
      request = { url, options };
      return jsonResponse({ message: "ok" });
    },
  });

  assert.equal(
    request.url,
    "http://api.test/courses/lesson/45/material/12",
  );
  assert.equal(request.options.method, "PATCH");
  assert.equal(request.options.body.get("title"), "updated-slides.pdf");
});

test("getCourseSyllabus loads lessons for every chapter", async () => {
  const calls = [];
  const fetchImpl = async (url) => {
    calls.push(url);

    if (url.endsWith("/chapters")) {
      return jsonResponse({ data: [{ id: 2 }, { id: 3 }] });
    }

    const chapterId = Number(url.split("/").at(-2));
    return jsonResponse({ data: [{ id: chapterId * 10 }] });
  };

  const result = await getCourseSyllabus(7, {
    baseUrl: "http://api.test",
    fetchImpl,
  });

  assert.deepEqual(result, {
    chapters: [{ id: 2 }, { id: 3 }],
    lessons: { 2: [{ id: 20 }], 3: [{ id: 30 }] },
  });
  assert.deepEqual(calls, [
    "http://api.test/courses/7/chapters",
    "http://api.test/courses/chapter/2/lessons",
    "http://api.test/courses/chapter/3/lessons",
  ]);
});

test("getCourseSyllabus rejects invalid chapter payloads", async () => {
  await assert.rejects(
    getCourseSyllabus(7, {
      fetchImpl: async () => jsonResponse({ data: null }),
    }),
    /chapters response is invalid/,
  );
});

test("createChapter appends at the end and surfaces API errors", async () => {
  let request;

  await assert.rejects(
    createChapter(
      { courseId: "7", title: "  Grammar  " },
      {
        baseUrl: "http://api.test",
        fetchImpl: async (url, options) => {
          request = { url, options };
          return jsonResponse(
            { message: "Chapter position already exists" },
            { ok: false, status: 409 },
          );
        },
      },
    ),
    /Chapter position already exists/,
  );

  assert.equal(request.url, "http://api.test/courses/chapter/post");
  assert.deepEqual(JSON.parse(request.options.body), {
    course_id: 7,
    title: "Grammar",
  });
});

test("createLesson normalizes its payload and publishLesson uses PATCH", async () => {
  const calls = [];
  const fetchImpl = async (url, options) => {
    calls.push({ url, options });
    return jsonResponse({ data: { id: 45 } });
  };

  await createLesson(
    { chapterId: 8, title: "  Reading  ", content: "Practice" },
    { baseUrl: "http://api.test", fetchImpl },
  );
  await publishLesson(45, { baseUrl: "http://api.test", fetchImpl });

  assert.equal(calls[0].url, "http://api.test/courses/lesson/post");
  assert.deepEqual(JSON.parse(calls[0].options.body), {
    chapter_id: 8,
    title: "Reading",
    lesson_content: "Practice",
  });
  assert.equal(calls[1].url, "http://api.test/courses/lesson/45/publish");
  assert.equal(calls[1].options.method, "PATCH");
  assert.equal(calls[1].options.credentials, "include");
});
