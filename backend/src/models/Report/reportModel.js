const pool = require("../../db");

async function findEligibleEnrollment(courseId, learnerId) {
  const sql = `
    SELECT id, status
    FROM enrollments
    WHERE course_id = $1
      AND learner_id = $2
      AND status IN ('active', 'completed')
    LIMIT 1
  `;

  const result = await pool.query(sql, [courseId, learnerId]);

  return result.rows[0] ?? null;
}

async function findOpenReport(courseId, reporterId) {
  const sql = `
    SELECT id, status
    FROM content_reports
    WHERE course_id = $1
      AND reporter_id = $2
      AND status IN ('pending', 'reviewing')
    LIMIT 1
  `;

  const result = await pool.query(sql, [courseId, reporterId]);

  return result.rows[0] ?? null;
}

async function createReport(courseId, reporterId, reason) {
  const sql = `
    INSERT INTO content_reports (
      reporter_id,
      course_id,
      reason,
      status,
      created_at
    )
    VALUES ($1, $2, $3, 'pending', NOW())
    RETURNING *
  `;

  const result = await pool.query(sql, [
    reporterId,
    courseId,
    reason,
  ]);

  return result.rows[0];
}

async function findCourseById(courseId) {
  const sql = `
    SELECT id, instructor_id
    FROM courses
    WHERE id = $1
  `;

  const result = await pool.query(sql, [courseId]);

  return result.rows[0] ?? null;
}

async function listReports({ courseId, reporterId, status, limit, offset }) {
  const sql = `
    SELECT id, reporter_id, course_id, reason, status, created_at, resolved_at
    FROM content_reports
    WHERE course_id = $1
      AND ($2::bigint IS NULL OR reporter_id = $2::bigint)
      AND ($3::varchar IS NULL OR status = $3::varchar)
    ORDER BY created_at DESC, id DESC
    LIMIT $4 OFFSET $5
  `;

  const result = await pool.query(sql, [
    courseId, reporterId, status, limit + 1, offset,
  ]);

  return result.rows;
}
async function adminListReports({
  status,
  limit,
  offset,
}) {
  const sql = `
    SELECT
      id,
      reporter_id,
      course_id,
      reason,
      status,
      created_at,
      resolved_at
    FROM content_reports
    WHERE ($1::varchar IS NULL OR status = $1::varchar)
    ORDER BY created_at DESC, id DESC
    LIMIT $2 OFFSET $3
  `;

  const result = await pool.query(sql, [
    status,
    limit + 1,
    offset,
  ]);

  return result.rows;
}


async function reviewReport({
  reportId,
  adminId,
  status,
  resolutionNote,
}) {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    // Get the current report
    const reportResult = await client.query(
      `
      SELECT
        id,
        reporter_id,
        course_id,
        lesson_id,
        discussion_id,
        review_id,
        reason,
        status
      FROM content_reports
      WHERE id = $1
      FOR UPDATE
      `,
      [reportId],
    );

    if (reportResult.rows.length === 0) {
      throw new Error("Report not found.");
    }

    const report = reportResult.rows[0];

    // Only unresolved reports can be reviewed
    if (!["pending", "reviewing"].includes(report.status)) {
      throw new Error("This report has already been reviewed.");
    }

    // Update report
    const updateResult = await client.query(
      `
      UPDATE content_reports
      SET
        status = $1,
        reviewed_by = $2,
        resolution_note = $3,
        resolved_at = NOW()
      WHERE id = $4
      RETURNING *
      `,
      [
        status,
        adminId,
        resolutionNote || null,
        reportId,
      ],
    );

    // Create notification for reporter
    const notificationTitle = "Report reviewed";

    let notificationBody;

    if (status === "dismissed") {
      notificationBody =
        "Your report has been reviewed and dismissed. The reported content was found not to violate our guidelines.";
    } else {
      notificationBody =
        "Your report has been reviewed and appropriate action will be taken regarding the reported content.";
    }

    await client.query(
      `
      INSERT INTO notifications (
        recipient_id,
        notification_type,
        title,
        body,
        dedupe_key,
        course_id,
        lesson_id,
        created_at
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())
      ON CONFLICT (recipient_id, dedupe_key) DO NOTHING
      `,
      [
        report.reporter_id,
        "moderation",
        notificationTitle,
        notificationBody,
        `report-${report.id}-${status}`,
        report.course_id,
        report.lesson_id,
      ],
    );

    // Audit log
    await client.query(
      `
      INSERT INTO audit_logs (
        actor_id,
        actor_role_snapshot,
        action,
        entity_type,
        entity_id,
        before_data,
        after_data,
        reason,
        created_at
      )
      VALUES (
        $1,
        'admin',
        'review_report',
        'content_report',
        $2,
        $3,
        $4,
        $5,
        NOW()
      )
      `,
      [
        adminId,
        String(report.id),
        JSON.stringify({
          status: report.status,
        }),
        JSON.stringify({
          status,
          reviewed_by: adminId,
          resolution_note: resolutionNote || null,
        }),
        resolutionNote || null,
      ],
    );

    await client.query("COMMIT");

    return updateResult.rows[0];
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}



module.exports = {
  findEligibleEnrollment,
  findOpenReport,
  createReport,
  findCourseById,
  listReports,
  adminListReports,
  reviewReport,

};
