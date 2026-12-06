const API_BASE_URL =
  import.meta.env?.VITE_API_BASE_URL ?? "http://localhost:3000";

export function getCourseAssetUrl(url, baseUrl = API_BASE_URL) {
  if (!url) {
    return "";
  }

  const normalizedUrl = url.replace(/\\/g, "/");
  if (/^https?:\/\//i.test(normalizedUrl)) {
    return normalizedUrl;
  }

  return `${baseUrl.replace(/\/+$/, "")}/${normalizedUrl.replace(/^\/+/, "")}`;
}

export function getCourseApiUrl(path, baseUrl = API_BASE_URL) {
  return `${baseUrl.replace(/\/+$/, "")}/${path.replace(/^\/+/, "")}`;
}

async function requestJson(path, options, fetchImpl, baseUrl, fallbackMessage) {
  const response = await fetchImpl(`${baseUrl}${path}`, options);
  let payload = null;

  try {
    payload = await response.json();
  } catch {
    if (response.ok) {
      throw new Error("The server returned an invalid response.");
    }
  }

  if (!response.ok) {
    throw new Error(
      payload?.message || `${fallbackMessage} (HTTP ${response.status})`,
    );
  }

  if (payload === null) {
    throw new Error("The server returned an invalid response.");
  }

  return payload;
}

export async function getCourse(
  courseId,
  { signal, fetchImpl = fetch, baseUrl = API_BASE_URL } = {},
) {
  const response = await requestJson(
    `/courses/get/${courseId}`,
    { credentials: "include", signal },
    fetchImpl,
    baseUrl,
    "Could not load course",
  );
  return response?.data ?? response;
}

export async function updateCourse(
  courseId,
  courseData,
  { signal, fetchImpl = fetch, baseUrl = API_BASE_URL } = {},
) {
  return requestJson(
    `/courses/${courseId}`,
    {
      method: "PATCH",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(courseData),
      signal,
    },
    fetchImpl,
    baseUrl,
    "Could not update course",
  );
}

export async function getCourseSyllabus(
  courseId,
  { signal, fetchImpl = fetch, baseUrl = API_BASE_URL } = {},
) {
  const response = await requestJson(
    `/courses/${courseId}/chapters`,
    { credentials: "include", signal },
    fetchImpl,
    baseUrl,
    "Could not load course chapters",
  );

  if (!Array.isArray(response.data)) {
    throw new Error("The course chapters response is invalid.");
  }

  const lessonsByChapter = await Promise.all(
    response.data.map(async (chapter) => {
      const lessonResponse = await requestJson(
        `/courses/chapter/${chapter.id}/lessons`,
        { credentials: "include", signal },
        fetchImpl,
        baseUrl,
        `Could not load lessons for chapter ${chapter.id}`,
      );

      if (!Array.isArray(lessonResponse.data)) {
        throw new Error(
          `The lessons response for chapter ${chapter.id} is invalid.`,
        );
      }

      return [chapter.id, lessonResponse.data];
    }),
  );

  return {
    chapters: response.data,
    lessons: Object.fromEntries(lessonsByChapter),
  };
}

export async function createChapter(
  { courseId, title, position },
  { signal, fetchImpl = fetch, baseUrl = API_BASE_URL } = {},
) {
  return requestJson(
    "/courses/chapter/post",
    {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        course_id: Number(courseId),
        title: title.trim(),
        ...(position !== undefined
          ? { position: Number(position) }
          : {}),
      }),
      signal,
    },
    fetchImpl,
    baseUrl,
    "Could not create chapter",
  );
}

export async function createLesson(
  { chapterId, title, content },
  { signal, fetchImpl = fetch, baseUrl = API_BASE_URL } = {},
) {
  return requestJson(
    "/courses/lesson/post",
    {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chapter_id: chapterId,
        title: title.trim(),
        lesson_content: content,
      }),
      signal,
    },
    fetchImpl,
    baseUrl,
    "Could not create lesson",
  );
}

export async function getLesson(
  lessonId,
  { signal, fetchImpl = fetch, baseUrl = API_BASE_URL } = {},
) {
  const response = await requestJson(
    `/courses/lesson/get/${lessonId}`,
    { credentials: "include", signal },
    fetchImpl,
    baseUrl,
    "Could not load lesson",
  );
  return response?.data ?? response;
}

export async function getLessonContent(
  courseId,
  lessonId,
  { signal, fetchImpl = fetch, baseUrl = API_BASE_URL } = {},
) {
  const response = await requestJson(
    `/courses/${courseId}/lesson/${lessonId}/content`,
    { credentials: "include", signal },
    fetchImpl,
    baseUrl,
    "Could not load lesson content",
  );
  return response?.data ?? response;
}

export async function updateLesson(
  lessonId,
  lessonData,
  { signal, fetchImpl = fetch, baseUrl = API_BASE_URL } = {},
) {
  return requestJson(
    `/courses/lesson/${lessonId}`,
    {
      method: "PATCH",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(lessonData),
      signal,
    },
    fetchImpl,
    baseUrl,
    "Could not update lesson",
  );
}

export async function reorderChapter(
  chapterId,
  position,
  { signal, fetchImpl = fetch, baseUrl = API_BASE_URL } = {},
) {
  return requestJson(
    `/courses/chapter/${chapterId}/position`,
    {
      method: "PATCH",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ position }),
      signal,
    },
    fetchImpl,
    baseUrl,
    "Could not reorder chapter",
  );
}

export async function reorderLesson(
  lessonId,
  position,
  { signal, fetchImpl = fetch, baseUrl = API_BASE_URL } = {},
) {
  return requestJson(
    `/courses/lesson/${lessonId}/position`,
    {
      method: "PATCH",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ position }),
      signal,
    },
    fetchImpl,
    baseUrl,
    "Could not reorder lesson",
  );
}

export function getVideoDuration(videoFile) {
  return new Promise((resolve, reject) => {
    const video = document.createElement("video");
    const objectUrl = URL.createObjectURL(videoFile);
    const finish = (callback, value) => {
      URL.revokeObjectURL(objectUrl);
      callback(value);
    };

    video.preload = "metadata";
    video.onloadedmetadata = () => {
      const duration = Math.ceil(video.duration);
      if (Number.isSafeInteger(duration) && duration > 0) {
        finish(resolve, duration);
      } else {
        finish(reject, new Error("The selected video has an invalid duration."));
      }
    };
    video.onerror = () => {
      finish(reject, new Error("Could not read the selected video's duration."));
    };
    video.src = objectUrl;
  });
}

export async function addLessonVideo(
  lessonId,
  videoFile,
  durationSeconds,
  { signal, fetchImpl = fetch, baseUrl = API_BASE_URL } = {},
) {
  const formData = new FormData();
  formData.append("video", videoFile);
  formData.append("duration_seconds", String(durationSeconds));

  return requestJson(
    `/courses/lesson/${lessonId}/video`,
    {
      method: "POST",
      credentials: "include",
      body: formData,
      signal,
    },
    fetchImpl,
    baseUrl,
    "Could not add video",
  );
}

export async function updateLessonVideo(
  lessonId,
  videoFile,
  durationSeconds,
  { signal, fetchImpl = fetch, baseUrl = API_BASE_URL } = {},
) {
  const formData = new FormData();
  formData.append("video", videoFile);
  formData.append("duration_seconds", String(durationSeconds));

  return requestJson(
    `/courses/lesson/${lessonId}/video`,
    {
      method: "PATCH",
      credentials: "include",
      body: formData,
      signal,
    },
    fetchImpl,
    baseUrl,
    "Could not update lesson video",
  );
}

export async function addLessonMaterial(
  lessonId,
  materialFile,
  { signal, fetchImpl = fetch, baseUrl = API_BASE_URL } = {},
) {
  const formData = new FormData();
  formData.append("material", materialFile);
  formData.append("title", materialFile.name);

  return requestJson(
    `/courses/lesson/${lessonId}/material`,
    { method: "POST", credentials: "include", body: formData, signal },
    fetchImpl,
    baseUrl,
    "Could not add lesson material",
  );
}

export async function getLessonMaterials(
  lessonId,
  { signal, fetchImpl = fetch, baseUrl = API_BASE_URL } = {},
) {
  const response = await requestJson(
    `/courses/lesson/${lessonId}/materials`,
    { credentials: "include", signal },
    fetchImpl,
    baseUrl,
    "Could not load lesson materials",
  );
  if (!Array.isArray(response.data)) {
    throw new Error("The lesson materials response is invalid.");
  }
  return response.data;
}

export async function addLessonMaterialLink(
  lessonId,
  { title, resource_url, text_content, position },
  { signal, fetchImpl = fetch, baseUrl = API_BASE_URL } = {},
) {
  return requestJson(
    "/courses/material/post",
    {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        lesson_id: lessonId,
        title: title.trim(),
        material_type: "text",
        resource_url: resource_url.trim(),
        text_content: text_content.trim(),
        position: Number(position),
        is_required: false,
      }),
      signal,
    },
    fetchImpl,
    baseUrl,
    "Could not add lesson link",
  );
}

export async function updateLessonMaterialLink(
  lessonId,
  materialId,
  { title, resource_url, text_content },
  { signal, fetchImpl = fetch, baseUrl = API_BASE_URL } = {},
) {
  return requestJson(
    `/courses/lesson/${lessonId}/material/${materialId}/details`,
    {
      method: "PATCH",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: title.trim(),
        resource_url: resource_url.trim(),
        text_content: text_content.trim(),
      }),
      signal,
    },
    fetchImpl,
    baseUrl,
    "Could not update lesson link",
  );
}

export async function deleteLessonMaterial(
  lessonId,
  materialId,
  { signal, fetchImpl = fetch, baseUrl = API_BASE_URL } = {},
) {
  return requestJson(
    `/courses/lesson/${lessonId}/material/${materialId}`,
    { method: "DELETE", credentials: "include", signal },
    fetchImpl,
    baseUrl,
    "Could not delete lesson material",
  );
}

export async function reorderLessonMaterial(
  lessonId,
  materialId,
  position,
  { signal, fetchImpl = fetch, baseUrl = API_BASE_URL } = {},
) {
  return requestJson(
    `/courses/lesson/${lessonId}/material/${materialId}/position`,
    {
      method: "PATCH",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ position: Number(position) }),
      signal,
    },
    fetchImpl,
    baseUrl,
    "Could not reorder lesson material",
  );
}

export async function updateLessonMaterial(
  lessonId,
  materialId,
  materialFile,
  { signal, fetchImpl = fetch, baseUrl = API_BASE_URL } = {},
) {
  const formData = new FormData();
  formData.append("material", materialFile);
  formData.append("title", materialFile.name);

  return requestJson(
    `/courses/lesson/${lessonId}/material/${materialId}`,
    {
      method: "PATCH",
      credentials: "include",
      body: formData,
      signal,
    },
    fetchImpl,
    baseUrl,
    "Could not update lesson material",
  );
}

export async function publishCourse(
  courseId,
  status,
  { signal, fetchImpl = fetch, baseUrl = API_BASE_URL } = {},
) {
  return requestJson(
    `/courses/${courseId}/publish`,
    {
      method: "PATCH",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ status }),
      signal,
    },
    fetchImpl,
    baseUrl,
    "Could not update course status",
  );
}

export async function publishLesson(
  lessonId,
  status,
  { signal, fetchImpl = fetch, baseUrl = API_BASE_URL } = {},
) {
  return requestJson(
    `/courses/lesson/${lessonId}/publish`,
    {
      method: "PATCH",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ status }),
      signal,
    },
    fetchImpl,
    baseUrl,
    "Could not update lesson status",
  );
}
