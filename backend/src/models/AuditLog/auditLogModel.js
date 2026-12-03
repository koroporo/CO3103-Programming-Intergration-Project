const pool = require("../../db");

// Cột trả về cho client. BIGINT ép sang text để JS không mất độ chính xác.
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
  CASE WHEN accounts.id IS NULL THEN NULL ELSE json_build_object(
    'id', accounts.id::text,
    'full_name', accounts.full_name,
    'email', accounts.email
  ) END AS actor
`;

// client: truyền vào client của transaction đang mở để audit được ghi/rollback
// cùng thao tác chính; bỏ trống thì dùng pool.
// beforeData / afterData là chuỗi JSON (đã che dữ liệu nhạy cảm) hoặc null.
async function create(entry, client = pool) {
  const sql = `
    INSERT INTO audit_logs (
      actor_id, actor_role_snapshot, action, entity_type, entity_id,
      before_data, after_data, reason, created_at
    ) VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb, $8, NOW())
    RETURNING id::text AS id
  `;
  const values = [
    entry.actor_id,            // $1: ai thực hiện (NULL nếu là hệ thống)
    entry.actor_role_snapshot, // $2: role tại thời điểm thực hiện
    entry.action,              // $3: thao tác gì
    entry.entity_type,         // $4: loại đối tượng
    entry.entity_id,           // $5: id đối tượng (snapshot, không FK)
    entry.before_data,         // $6
    entry.after_data,          // $7
    entry.reason,              // $8
  ];

  const result = await client.query(sql, values);
  return result.rows[0].id;
}

async function findById(id) {
  const sql = `
    SELECT ${SELECT_COLUMNS}
    FROM audit_logs
    LEFT JOIN accounts ON accounts.id = audit_logs.actor_id
    WHERE audit_logs.id = $1
  `;
  const result = await pool.query(sql, [id]);
  return result.rows[0] || null;
}

// Lấy limit + 1 dòng để service biết còn trang sau hay không.
async function list(filters) {
  const sql = `
    SELECT ${SELECT_COLUMNS}
    FROM audit_logs
    LEFT JOIN accounts ON accounts.id = audit_logs.actor_id
    WHERE ($1::bigint IS NULL OR audit_logs.actor_id = $1)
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
