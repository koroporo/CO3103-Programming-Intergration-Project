const pool = require("../../db");

async function listByRecipient(recipientId) {
  const { rows } = await pool.query(
    `SELECT * FROM notifications WHERE recipient_id = $1
     ORDER BY created_at DESC, id DESC`,
    [recipientId]
  );
  return rows;
}

async function insert(data) {
  const { rows } = await pool.query(
    `INSERT INTO notifications
       (recipient_id, notification_type, title, body, dedupe_key,
        course_id, lesson_id, assessment_id, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW())
     ON CONFLICT (recipient_id, dedupe_key) DO NOTHING
     RETURNING *`,
    [
      data.recipient_id, data.notification_type, data.title, data.body,
      data.dedupe_key, data.course_id, data.lesson_id, data.assessment_id
    ]
  );
  return rows[0];
}
async function markAsRead(notificationId, recipientId) {
  const { rows } = await pool.query(
    `
    UPDATE notifications
    SET read_at = NOW()
    WHERE id = $1
      AND recipient_id = $2
      AND read_at IS NULL
    RETURNING *
    `,
    [notificationId, recipientId]
  );

  return rows[0];
}

async function markAllAsRead(recipientId) {
  const { rowCount } = await pool.query(
    `
    UPDATE notifications
    SET read_at = NOW()
    WHERE recipient_id = $1
      AND read_at IS NULL
    `,
    [recipientId]
  );

  return rowCount;
}
async function insertWithClient(client, data) {
  const { rows } = await client.query(
    `INSERT INTO notifications
       (recipient_id, notification_type, title, body, dedupe_key,
        course_id, lesson_id, assessment_id, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW())
     ON CONFLICT (recipient_id, dedupe_key) DO NOTHING
     RETURNING *`,
    [
      data.recipient_id,
      data.notification_type,
      data.title,
      data.body,
      data.dedupe_key,
      data.course_id,
      data.lesson_id,
      data.assessment_id,
    ]
  );

  return rows[0];
}


module.exports = { listByRecipient, insert, markAllAsRead, markAsRead, insertWithClient };
