const express = require("express");
const router = express.Router();
const reviewController = require("../../controllers/Review/reviewControllers");
const { authenticate } = require("../../middleware/Authentication/authMiddleware");
const { authorizeRoles } = require("../../middleware/Authentication/roleMiddleware");

router.get("/:courseId/reviews", reviewController.getReviews);

router.post(
  "/:courseId/reviews",
  authenticate,
  authorizeRoles("learner", "user", "instructor"),
  reviewController.postReview
);

router.get(
  "/:courseId/reviews/me",
  authenticate,
  reviewController.getMyReview
);

module.exports = router;