const auditLogService = require("../../services/AuditLog/auditLogService");

async function create(req, res) {
  const auditLog = await auditLogService.create(req.body, req.user);
  res.status(201).json({ message: "Audit log created successfully", data: auditLog });
}

async function list(req, res) {
  const result = await auditLogService.list(req.query);
  res.json(result);
}

async function getById(req, res) {
  const auditLog = await auditLogService.getById(req.params.id);
  res.json({ data: auditLog });
}

module.exports = { create, list, getById };
