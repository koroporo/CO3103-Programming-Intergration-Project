
const courseCompletionService = require("../../services/Course/courseCompletionService");
const enrollmentService = require("../../services/Enrollment/enrollmentService");
const { positiveId } = require("../../utils/courseUltils");

async function completeCourse(req, res) {
  const courseId = positiveId(req.body?.courseId, "courseId");
  const result = await courseCompletionService.completeCourse({
    user: req.user,
    courseId,
  });
  return res.json(result);
}

async function getCompletedCourses(req, res) {
  const { limit, offset } = req.query;
  const { data, pagination } = await enrollmentService.list(
    { status: "completed", limit, offset },
    req.user,
  );
  const courses = data.map(({ course, completed_at }) => ({ ...course, completed_at }));
  return res.json({ courses, pagination });
}

module.exports = {
  completeCourse,
  getCompletedCourses,
};
