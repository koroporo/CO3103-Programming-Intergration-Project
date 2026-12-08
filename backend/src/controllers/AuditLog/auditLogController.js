const auditLogService = require("../../services/AuditLog/auditLogService");

async function create(req, res) {
  const auditLog = await auditLogService.create(req.body, req.user);
  res.status(201).json({ message: "Audit log created successfully", data: auditLog });
}

const list = async (req, res, next) => {
  try {
    const result = await auditLogService.list(req.query);

    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};

async function getById(req, res) {
  const auditLog = await auditLogService.getById(req.params.id);
  res.json({ data: auditLog });
}

module.exports = { create, list, getById };