const auditLogModel = require("../../models/AuditLog/auditLogModel");
const { createError, positiveId } = require("../../utils/courseUltils");
const {
  validateCreate,
  validateList,
  redactSensitive,
} = require("../../utils/auditLogUtils");

// POST /api/audit-logs: actor lấy từ token, không tin actor trong body.
async function create(body, user) {
  const data = validateCreate(body);

  const id = await auditLogModel.create({
    ...data,
    actor_id: user.id,
    actor_role_snapshot: user.role,
  });

  return auditLogModel.findById(id);
}

async function list(query) {
  const filters = validateList(query);
  const rows = await auditLogModel.list(filters);

  return {
    data: rows.slice(0, filters.limit),
    pagination: {
      limit: filters.limit,
      offset: filters.offset,
      has_more: rows.length > filters.limit,
    },
  };
}

async function getById(id) {
  const auditLogId = positiveId(id, "id");
  const auditLog = await auditLogModel.findById(auditLogId);
  if (!auditLog) {
    throw createError(404, "Audit log not found");
  }
  return auditLog;
}

// Dùng nội bộ cho các module khác (approve_instructor, suspend_user, ...).
// Truyền client của transaction để audit rollback cùng thao tác chính.
// actor = req.user, hoặc null nếu là tác vụ hệ thống.
async function record(
  { actor = null, action, entityType, entityId, before = null, after = null, reason = null },
  client,
) {
  const toJson = (value) => (value == null ? null : JSON.stringify(redactSensitive(value)));

  return auditLogModel.create(
    {
      actor_id: actor ? actor.id : null,
      actor_role_snapshot: actor ? actor.role : null,
      action,
      entity_type: entityType,
      entity_id: String(entityId),
      before_data: toJson(before),
      after_data: toJson(after),
      reason,
    },
    client,
  );
}

module.exports = { create, list, getById, record };
