// Express nhận diện middleware xử lý lỗi qua đủ 4 tham số này.
function getUnexpectedErrorMessage(req) {
  const method = req.method?.toUpperCase();
  const path = (req.originalUrl || req.path || "").split("?")[0];

  if (path.includes("/material")) {
    if (method === "POST") {
      return "Could not add this lesson material. Check the material details and try again.";
    }
    if (method === "DELETE") {
      return "Could not delete this lesson material. Please try again.";
    }
    if (method === "PATCH" && path.endsWith("/position")) {
      return "Could not reorder lesson materials. Please try again.";
    }
    if (method === "PATCH") {
      return "Could not update this lesson material. Please try again.";
    }
    if (method === "GET") {
      return "Could not load lesson materials. Please try again.";
    }
  }

  if (path.startsWith("/courses")) {
    return "Could not complete this course request. Check the course details and try again.";
  }
  if (path.startsWith("/assessments") || path.startsWith("/assessment")) {
    return "Could not complete this assessment request. Please review the assessment details and try again.";
  }
  if (path.startsWith("/auth") || path.startsWith("/api/auth")) {
    return "Could not complete the account request. Please try again.";
  }
  if (path.startsWith("/preferences") || path.startsWith("/api/preferences")) {
    return "Could not save your learning preferences. Please try again.";
  }
  if (path.startsWith("/role-applications")) {
    return "Could not process the instructor application. Please try again.";
  }

  return "The server could not complete this request. Please try again. If the problem continues, contact support.";
}

function errorHandler(error, req, res, next) {
  if (res.headersSent) {
    return next(error);
  }

  if (error.code === "23505") {
    return res.status(409).json({ message: "Slug or position already exists in this parent" });
  }
  // PostgreSQL 23503: khóa ngoại tham chiếu đến bản ghi không tồn tại.
  if (error.code === "23503") {
    return res.status(404).json({ message: "Referenced account, category, course, chapter or lesson not found" });
  }
  if (error.type === "entity.parse.failed") {
    return res.status(400).json({ message: "Invalid JSON body" });
  }
  if (error.type === "entity.too.large") {
    return res.status(413).json({ message: "Request body is too large" });
  }
  if (error.statusCode >= 400 && error.statusCode < 500) {
    return res.status(error.statusCode).json({ message: error.message });
  }
  console.error(`Request failed: ${req.method} ${req.originalUrl}`, error);
  res.status(500).json({ message: getUnexpectedErrorMessage(req) });
}

module.exports = { errorHandler };
