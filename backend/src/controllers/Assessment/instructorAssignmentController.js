
const service = require("../../services/Assessment/instructorAssignmentService");

function handleError(res, error) {
  console.error("Instructor assignment error:", error);

  return res.status(error.statusCode || 500).json({
    message:
      error.statusCode
        ? error.message
        : "Internal server error"
  });
}

// --------------------------------------------------
// 1. List submissions
// --------------------------------------------------

async function listSubmissions(req, res) {
  try {
    const result = await service.listSubmissions(
      req.params.courseId,
      req.user.id,
      req.query.status
    );

    return res.status(200).json({
      data: result
    });
  } catch (error) {
    return handleError(res, error);
  }
}

// --------------------------------------------------
// 2. Get submission details
// --------------------------------------------------

async function getSubmission(req, res) {
  try {
    const result = await service.getSubmission(
      req.params.attemptId,
      req.user.id
    );

    return res.status(200).json({
      data: result
    });
  } catch (error) {
    return handleError(res, error);
  }
}

// --------------------------------------------------
// 3. Grade submission
// --------------------------------------------------

async function gradeSubmission(req, res) {
  try {
    const result = await service.gradeSubmission(
      req.params.attemptId,
      req.user.id,
      req.body
    );

    return res.status(200).json({
      message: "Assignment graded successfully",
      data: result
    });
  } catch (error) {
    return handleError(res, error);
  }
}

const listAllSubmissions = async (req, res) => {
  try {
    const instructorId = req.user.id;

    const submissions =
      await service.listAllAwaitingSubmissions(instructorId);

    return res.status(200).json({
      success: true,
      data: submissions,
    });
  } catch (error) {
    console.error("Error fetching instructor submissions:", error);

    return res.status(500).json({
      success: false,
     message: error.message,
    });
  }
};

module.exports = {
  listSubmissions,
  getSubmission,
  gradeSubmission,
  listAllSubmissions,
};
