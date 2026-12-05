const reviewService = require("../../services/Review/reviewService");

async function getReviews(req, res) {
  const result = await reviewService.getCourseReviews(req.params.courseId);
  res.status(200).json(result);
}

async function postReview(req, res) {
  const review = await reviewService.createCourseReview(
    req.params.courseId,
    req.body,
    req.user
  );
  res.status(201).json({
    message: "Review submitted successfully",
    review,
  });
}

async function getMyReview(req, res, next) {
  try {
    const { courseId } = req.params;

    // Get the current user's ID from authentication middleware
    const learnerId = req.user.id;

    const result = await reviewService.getMyReview(
      courseId,
      learnerId
    );

    return res.status(200).json(result);
  } catch (error) {
    next(error);
  }
}

module.exports = {
  getReviews,
  postReview,
  getMyReview,
};