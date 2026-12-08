
const pool = require("../../db");

// Columns returned to the client.
const SELECT_COLUMNS = `
  audit_logs.id::text AS id,
  audit_logs.actor_id::text AS actor_id,
  audit_logs.actor_role_snapshot,
  audit_logs.action,
  audit_logs.entity_type,
  audit_logs.entity_id,
  audit_logs.before_data,
  audit_logs.after_data,
  audit_logs.reason,
  audit_logs.created_at,
  json_build_object(
    'id', accounts.id::text,
    'full_name', accounts.full_name,
    'email', accounts.email,
    'role', accounts.role
  ) AS actor
`;

// Create an audit log.
async function create(entry, client = pool) {
  const sql = `
    INSERT INTO audit_logs (
      actor_id, actor_role_snapshot, action, entity_type, entity_id,
      before_data, after_data, reason, created_at
    ) VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb, $8, NOW())
    RETURNING id::text AS id
  `;

  const values = [
    entry.actor_id,
    entry.actor_role_snapshot,
    entry.action,
    entry.entity_type,
    entry.entity_id,
    entry.before_data,
    entry.after_data,
    entry.reason,
  ];

  const result = await client.query(sql, values);
  return result.rows[0].id;
}

// Find one audit log, only if its actor is currently an admin.
async function findById(id) {
  const sql = `
    SELECT ${SELECT_COLUMNS}
    FROM audit_logs
    INNER JOIN accounts
      ON accounts.id = audit_logs.actor_id
    WHERE audit_logs.id = $1
      AND accounts.role = 'admin'
  `;

  const result = await pool.query(sql, [id]);
  return result.rows[0] || null;
}

// List audit logs performed by all currently active admin-role accounts.
async function list(filters) {
  const sql = `
    SELECT ${SELECT_COLUMNS}
    FROM audit_logs
    INNER JOIN accounts
      ON accounts.id = audit_logs.actor_id
    WHERE accounts.role = 'admin'
      AND ($1::bigint IS NULL OR audit_logs.actor_id = $1)
      AND ($2::varchar IS NULL OR audit_logs.action = $2)
      AND ($3::varchar IS NULL OR audit_logs.entity_type = $3)
      AND ($4::varchar IS NULL OR audit_logs.entity_id = $4)
      AND ($5::timestamptz IS NULL OR audit_logs.created_at >= $5)
      AND ($6::timestamptz IS NULL OR audit_logs.created_at <= $6)
    ORDER BY audit_logs.created_at DESC, audit_logs.id DESC
    LIMIT $7 OFFSET $8
  `;

  const values = [
    filters.actor_id,
    filters.action,
    filters.entity_type,
    filters.entity_id,
    filters.from,
    filters.to,
    filters.limit + 1,
    filters.offset,
  ];

  const result = await pool.query(sql, values);
  return result.rows;
}

module.exports = { create, findById, list };
