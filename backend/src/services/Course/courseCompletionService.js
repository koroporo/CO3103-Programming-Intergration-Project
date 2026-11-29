
const courseCompletionModel = require("../../models/Course/courseCompletionModel");
const enrollmentModel = require("../../models/Enrollment/enrollmentModel");
const { createError } = require("../../utils/courseUltils");
const { rankCourses } = require("./courseRecommendationRanking");

function formatRecommendation(course) {
  return {
    course_id: course.course_id,
    course_title: course.course_title,
    skill_id: course.skill_id,
    skill_code: course.skill_code,
    initial_band: course.initial_band,
    recommendation_type: `Match #${course.rank}`,
    rank: course.rank,
    match_score: course.match_score,
    reason: course.reason,
  };
}

async function completeCourse({ user, courseId }) {
  return enrollmentModel.withTransaction(async (client) => {
    const enrollment = await enrollmentModel.findByCourse(client, user.id, courseId);
    if (!enrollment) {
      throw createError(404, "Enrollment not found.");
    }

    if (enrollment.status === "active") {
      const completed = await enrollmentModel.completeEnrollment(client, enrollment.id);
      await enrollmentModel.createAudit(client, user, "complete_course", enrollment, completed);
    } else if (enrollment.status !== "completed") {
      throw createError(409, "Only active enrollments can be completed.");
    }

    const final = await courseCompletionModel.findFinalResult(client, enrollment);
    if (!final?.is_passed) {
      return {
        eligible: false,
        score: final?.score ?? null,
        message: "Course completed. Pass the course final to unlock recommendations.",
        recommendations: [],
      };
    }

    const candidates = await courseCompletionModel.listCandidates(client, user.id);
    const ranked = rankCourses(candidates);
    await courseCompletionModel.saveRecommendations(client, user.id, final.id, ranked);

    return {
      eligible: true,
      score: final.score,
      message: ranked.length ? "Here are your recommended courses." : "No matching courses available.",
      recommendations: ranked.map(formatRecommendation),
    };
  });
}

module.exports = {
  completeCourse,
};
