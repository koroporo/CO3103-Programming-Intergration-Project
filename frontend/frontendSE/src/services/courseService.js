const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL ?? "http://localhost:3000";

export async function getCourses({
  search = "",
  skill = "",
  band = "",
  page = 1,
  limit = 20,
  signal,
} = {}) {
  const query = new URLSearchParams();

  if (search.trim()) {
    query.set("search", search.trim());
  }
  if (skill) {
    query.set("skill", skill);
  }
  if (band) {
    query.set("band", band);
  }
  query.set("page", String(page));
  query.set("limit", String(limit));

  const queryString = query.toString();
  const response = await fetch(
    `${API_BASE_URL}/courses/search${queryString ? `?${queryString}` : ""}`,
    { credentials: "include", signal },
  );

  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.error ?? body.message ?? "Could not load courses.");
  }

  const body = await response.json();
  if (
    !Array.isArray(body.courses) ||
    !Number.isInteger(body.page) ||
    !Number.isInteger(body.limit) ||
    !Number.isInteger(body.total)
  ) {
    throw new Error("The course catalogue returned an invalid response.");
  }

  return body;
}

export async function getEnrolledCourses(userId, { signal } = {}) {
  const response = await fetch(
    `${API_BASE_URL}/courses/user/${encodeURIComponent(userId)}`,
    { credentials: "include", signal },
  );
  const body = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(body.message ?? "Could not load your course progress.");
  }
  if (!Array.isArray(body.data)) {
    throw new Error("Your course progress response was invalid.");
  }

  return body.data;
}

export function getCourseThumbnailUrl(thumbnail) {
  if (!thumbnail || typeof thumbnail !== "string") return "";
  if (/^(https?:\/\/|data:image\/)/i.test(thumbnail)) return thumbnail;

  const normalized = thumbnail.replace(/\\/g, "/").replace(/^\/+/, "");
  if (normalized.startsWith("uploads/")) {
    return `${API_BASE_URL}/${normalized}`;
  }
  return `/${normalized}`;
}