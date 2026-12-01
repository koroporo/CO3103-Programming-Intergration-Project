const reportService = require("../../services/Report/reportService");

async function createReport(req, res) {
  const report = await reportService.createReport(
    req.params.id,
    req.body,
    req.user,
  );

  return res.status(201).json({
    message: "Report submitted successfully",
    data: report,
  });
}

async function listReports(req, res) {
  const result = await reportService.listReports(
    req.params.id,
    req.query,
    req.user,
  );

  return res.json(result);
}

async function adminListReports(req, res) {
  const result = await reportService.adminListReports(req.query, req.user);

  return res.json(result);
}

async function reviewReport(req, res) {
  try {
    const report = await reportService.reviewReport(
      req.params.id,
      req.body,
      req.user,
    );

    return res.json({
      message: "Report reviewed successfully.",
      report,
    });
  } catch (error) {
    return sendError(res, error);
  }
}


module.exports = {
  createReport,
  listReports,
  adminListReports,
  reviewReport,


};
