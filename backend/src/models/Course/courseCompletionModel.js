const { randomUUID } = require("node:crypto");


async function findFinalResult(client, enrollment) {
  const result = await client.query(
    `SELECT
       attempt.id,
       attempt.is_passed,
       ROUND(
         100 * attempt.score / NULLIF(attempt.max_points, 0),
         2
       )::float8 AS score
     FROM assessments AS exam
     LEFT JOIN assessment_attempts AS attempt
       ON attempt.assessment_id = exam.id
       AND attempt.learner_id = $2
       AND attempt.enrollment_id = $3
       AND attempt.status = 'graded'
     WHERE exam.course_id = $1
       AND exam.is_final = TRUE
       AND exam.status IN ('published', 'closed')
     ORDER BY
       attempt.is_passed DESC NULLS LAST,
       attempt.id DESC
     LIMIT 1`,
    [enrollment.course_id, enrollment.learner_id, enrollment.id],
  );

  return result.rows[0];
}


async function listCandidates(client, learnerId) {
  const result = await client.query(
    `WITH latest_event AS (
       SELECT DISTINCT ON (skill_id) skill_id, rating_before, rating_after
       FROM learner_rating_events
       WHERE learner_id = $1
       ORDER BY skill_id, created_at DESC, id DESC
     ), entry_requirements AS (
       SELECT p.course_id,
              BOOL_AND(COALESCE(s.estimated_band >= p.minimum_band, false)) AS met,
              JSONB_AGG(JSONB_BUILD_OBJECT('skill_id', p.skill_id::text,
                'minimum_band', p.minimum_band, 'learner_band', s.estimated_band)
                ORDER BY p.skill_id) AS prerequisites
       FROM course_prerequisites AS p
       LEFT JOIN learner_skill_states AS s ON s.skill_id = p.skill_id AND s.learner_id = $1
       GROUP BY p.course_id
     )
     SELECT c.id AS course_id, c.title AS course_title, sk.id AS skill_id, sk.code AS skill_code,
            cs.initial_band::float8, cs.current_difficulty_rating::float8 AS difficulty_rating,
            s.estimated_band::float8, s.ability_rating::float8,
            a.target_skill, COALESCE(s.target_band, a.target_overall_band)::float8 AS target_band,
            a.target_exam_date::text, e.rating_before::float8, e.rating_after::float8,
            COALESCE(r.prerequisites, '[]'::jsonb) AS prerequisites
     FROM courses AS c
     JOIN course_skills AS cs ON cs.course_id = c.id
     JOIN skills AS sk ON sk.id = cs.skill_id
     JOIN accounts AS a ON a.id = $1
     LEFT JOIN learner_skill_states AS s ON s.skill_id = sk.id AND s.learner_id = a.id
     LEFT JOIN latest_event AS e ON e.skill_id = sk.id
     LEFT JOIN entry_requirements AS r ON r.course_id = c.id
     WHERE c.status = 'published' AND COALESCE(r.met, true)
       AND NOT EXISTS (
         SELECT 1 FROM enrollments
         WHERE learner_id = $1 AND course_id = c.id AND status IN ('active', 'completed')
       )
     ORDER BY c.id, sk.id`,
    [learnerId],
  );
  return result.rows;
}

async function saveRecommendations(client, learnerId, attemptId, ranked) {
  if (!ranked.length) return;

  const version = "course-match-v1";
  const snapshot = { attempt_id: attemptId, matches: ranked };
  const existing = await client.query(
    `SELECT 1 FROM recommendations
     WHERE learner_id = $1 AND algorithm_version = $2 AND input_snapshot = $3::jsonb
     LIMIT 1`,
    [learnerId, version, snapshot],
  );
  if (existing.rowCount) return;

  const batchId = randomUUID();
  for (const item of ranked) {
    await client.query(
      `INSERT INTO recommendations
       (batch_id, learner_id, course_id, rank, match_score, reason, algorithm_version, input_snapshot, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW())`,
      [batchId, learnerId, item.course_id, item.rank, item.match_score, item.reason, version, snapshot],
    );
  }
}
async function updateLearnerSkillStates(client, learnerId, courseId) {
  await client.query(
    `INSERT INTO learner_skill_states (
       learner_id,
       skill_id,
       estimated_band,
       ability_rating,
       mastery_score,
       updated_at
     )
     SELECT
       $1,
       cs.skill_id,
       cs.initial_band,
       0,
       0,
       NOW()
     FROM course_skills AS cs
     WHERE cs.course_id = $2
     ON CONFLICT (learner_id, skill_id)
     DO UPDATE SET
       estimated_band = EXCLUDED.estimated_band,
       updated_at = NOW()`,
    [learnerId, courseId]
  );
}



module.exports = { findFinalResult, listCandidates, saveRecommendations, updateLearnerSkillStates };
