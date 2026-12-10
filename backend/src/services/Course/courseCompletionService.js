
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
    const enrollment = await enrollmentModel.findByCourse(
      client,
      user.id,
      courseId
    );

    if (!enrollment) {
      throw createError(404, "Enrollment not found.");
    }

    if (
      enrollment.status !== "active" &&
      enrollment.status !== "completed"
    ) {
      throw createError(409, "Only active enrollments can be completed.");
    }
console.log("[1] Enrollment:", enrollment);
    // Check the final assessment before completing enrollment.
    const final = await courseCompletionModel.findFinalResult(
      client,
      enrollment
    );
console.log("[2] Final result:", final);
    // No final assessment is required, but if one exists,
    // the learner must pass it.
    if (final && final.is_passed !== true) {
      return {
        eligible: false,
        score: final.score ?? null,
        message: "You must pass the final assessment before completing this course.",
        recommendations: [],
      };
    }

    // Complete enrollment only after passing the final assessment.
    if (enrollment.status === "active") {
      const completed = await enrollmentModel.completeEnrollment(
        client,
        enrollment.id
      );
console.log("[3] Enrollment completion stage passed");
      await enrollmentModel.createAudit(
        client,
        user,
        "complete_course",
        enrollment,
        completed
      );
    }
    // Update learner estimated bands based on completed course skills
await courseCompletionModel.updateLearnerSkillStates(
  client,
  user.id,
  courseId
);
console.log("[4] Skill states updated");
    // Generate recommendations.
    const candidates = await courseCompletionModel.listCandidates(
      client,
      user.id
    );
console.log("[5] Candidates:", candidates.length);
    const ranked = rankCourses(candidates);
console.log("[6] Recommendations ranked:", ranked.length);
    // final.id can be null when the course has no final assessment.
    await courseCompletionModel.saveRecommendations(
      client,
      user.id,
      final?.id ?? null,
      ranked
    );
console.log("[7] Recommendations saved");
    return {
      eligible: true,
      score: final?.score ?? null,
      message: ranked.length
        ? "Here are your recommended courses."
        : "No matching courses available.",
      recommendations: ranked.map(formatRecommendation),
    };
  });
}


module.exports = {
  completeCourse,
};
