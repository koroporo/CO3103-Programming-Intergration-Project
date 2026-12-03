const { createError, validateBody, positiveId } = require("./courseUltils");

function requiredText(value, field, maxLength) {
  if (typeof value !== "string" || !value.trim()) {
    throw createError(400, `${field} is required and must be a non-empty string`);
  }
  const text = value.trim();
  if (text.length > maxLength) {
    throw createError(400, `${field} must not exceed ${maxLength} characters`);
  }
  return text;
}

function optionalText(value, field, maxLength) {
  if (value === undefined || value === null || value === "") {
    return null;
  }
  return requiredText(value, field, maxLength);
}

// Các field client được phép gửi khi POST. actor_id, actor_role_snapshot,
// created_at do server tự điền từ token và thời điểm ghi.
const ALLOWED_FIELDS = [
  "action",
  "entity_type",
  "entity_id",
  "before_data",
  "after_data",
  "reason",
];

// Theo COMMENT của audit_logs.before_data: không lưu password_hash, token,
// dữ liệu nhạy cảm. So khớp không phân biệt hoa thường và bỏ dấu _ / -.
const SENSITIVE_KEYS = new Set([
  "password",
  "passwordhash",
  "newpassword",
  "oldpassword",
  "currentpassword",
  "token",
  "accesstoken",
  "refreshtoken",
  "resettoken",
  "tokenhash",
  "jwt",
  "secret",
  "apikey",
  "authorization",
  "cookie",
]);

const REDACTED = "[REDACTED]";
const MAX_JSON_BYTES = 64 * 1024;

function isSensitiveKey(key) {
  return SENSITIVE_KEYS.has(key.toLowerCase().replace(/[_-]/g, ""));
}

// Trả về bản sao đã che các key nhạy cảm, đi sâu vào object/array lồng nhau.
function redactSensitive(value) {
  if (Array.isArray(value)) {
    return value.map(redactSensitive);
  }
  if (value && typeof value === "object") {
    const result = {};
    for (const [key, child] of Object.entries(value)) {
      result[key] = isSensitiveKey(key) ? REDACTED : redactSensitive(child);
    }
    return result;
  }
  return value;
}

function optionalJson(value, field) {
  if (value === undefined || value === null) {
    return null;
  }
  if (typeof value !== "object") {
    throw createError(400, `${field} must be a JSON object, array or null`);
  }
  const json = JSON.stringify(redactSensitive(value));
  if (Buffer.byteLength(json, "utf8") > MAX_JSON_BYTES) {
    throw createError(400, `${field} must not exceed ${MAX_JSON_BYTES} bytes`);
  }
  return json;
}

function entityId(value) {
  if (typeof value === "number" && Number.isSafeInteger(value)) {
    value = String(value);
  }
  return requiredText(value, "entity_id", 80);
}

function validateCreate(body) {
  validateBody(body);

  const unknown = Object.keys(body).filter((key) => !ALLOWED_FIELDS.includes(key));
  if (unknown.length > 0) {
    throw createError(
      400,
      `Unknown field(s): ${unknown.join(", ")}. Allowed: ${ALLOWED_FIELDS.join(", ")}`,
    );
  }

  return {
    action: requiredText(body.action, "action", 80),
    entity_type: requiredText(body.entity_type, "entity_type", 80),
    entity_id: entityId(body.entity_id),
    before_data: optionalJson(body.before_data, "before_data"),
    after_data: optionalJson(body.after_data, "after_data"),
    reason: optionalText(body.reason, "reason", 2000),
  };
}

function queryInteger(value, field, defaultValue) {
  if (value === undefined) {
    return defaultValue;
  }
  if (typeof value !== "string" || !/^\d{1,10}$/.test(value)) {
    throw createError(400, `${field} must be a non-negative integer`);
  }
  return Number(value);
}

function queryText(value, field) {
  if (value === undefined) {
    return null;
  }
  if (typeof value !== "string") {
    throw createError(400, `${field} must be provided once`);
  }
  return requiredText(value, field, 80);
}

function queryDate(value, field) {
  if (value === undefined) {
    return null;
  }
  if (typeof value !== "string" || Number.isNaN(Date.parse(value))) {
    throw createError(400, `${field} must be an ISO 8601 date or datetime`);
  }
  return new Date(value).toISOString();
}

function validateList(query) {
  const limit = queryInteger(query.limit, "limit", 20);
  if (limit < 1 || limit > 100) {
    throw createError(400, "limit must be an integer between 1 and 100");
  }

  const offset = queryInteger(query.offset, "offset", 0);
  if (offset > 2147483647) {
    throw createError(400, "offset must be an integer between 0 and 2147483647");
  }

  let actorId = null;
  if (query.actor_id !== undefined) {
    actorId = positiveId(query.actor_id, "actor_id");
  }

  const from = queryDate(query.from, "from");
  const to = queryDate(query.to, "to");
  if (from && to && from > to) {
    throw createError(400, "from must be before or equal to to");
  }

  return {
    actor_id: actorId,
    action: queryText(query.action, "action"),
    entity_type: queryText(query.entity_type, "entity_type"),
    entity_id: queryText(query.entity_id, "entity_id"),
    from,
    to,
    limit,
    offset,
  };
}

module.exports = {
  validateCreate,
  validateList,
  redactSensitive,
};
