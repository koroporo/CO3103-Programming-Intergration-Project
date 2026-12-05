const express = require("express");
const router = express.Router();

const { authenticate } = require("../../middleware/Authentication/authMiddleware");
const { authorizeRoles } = require("../../middleware/Authentication/roleMiddleware");
const controller = require("../../controllers/Assessment/instructorAssignmentController");

router.use(authenticate, authorizeRoles("instructor"));

router.get(
  "/courses/:courseId/assignment-submissions",
  controller.listSubmissions
);

router.get(
  "/assignment-attempts/:attemptId",
  controller.getSubmission
);

router.patch(
  "/assignment-attempts/:attemptId/grade",
  controller.gradeSubmission
);

router.get("/assignment-submissions", controller.listAllSubmissions);

module.exports = router;