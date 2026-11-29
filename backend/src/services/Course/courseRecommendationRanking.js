const weights = {
  targetSkill: 30,
  targetBand: 25,
  skillGap: 20,
  difficulty: 15,
  recentProgress: 10,
};

function scoreSkill(candidate) {
  const {
    skill_code, initial_band, target_skill, target_band, estimated_band,
    ability_rating, difficulty_rating, rating_before, rating_after,
  } = candidate;
  const reasons = [];
  let points = 0;

  if (skill_code.toLowerCase() === target_skill?.trim().toLowerCase()) {
    points += weights.targetSkill;
    reasons.push("matches your target skill");
  }
  if (target_band !== null) {
    const distance = Math.abs(initial_band - target_band);
    points += weights.targetBand / (1 + distance);
    if (distance <= 0.5) reasons.push("close to your target band");
  }
  if (estimated_band !== null) {
    const gap = (target_band ?? estimated_band + 0.5) - estimated_band;
    const gain = initial_band - estimated_band;
    if (gap > 0 && gain > 0) {
      points += weights.skillGap * Math.min(gain / gap, 1);
      reasons.push("helps close your skill gap");
    }
  }
  if (ability_rating !== null && difficulty_rating > 0) {
    const distance = Math.abs(difficulty_rating - ability_rating);
    points += weights.difficulty / (1 + distance / 150);
    if (distance <= 150) reasons.push("suits your current ability");
  }
  if (rating_before !== null && rating_after !== null && rating_after <= rating_before) {
    points += weights.recentProgress;
    reasons.push("revisits a skill with little recent progress");
  }

  return {
    ...candidate,
    match_score: Number(points.toFixed(5)),
    reason: [`${skill_code} band ${initial_band}`, ...reasons].join(", "),
  };
}

function rankCourses(candidates) {
  // keep the best matching skill for each course.
  const skills = candidates.map(scoreSkill).sort((a, b) => b.match_score - a.match_score);
  const courses = [];
  for (const skill of skills) {
    if (courses.some(course => course.course_id === skill.course_id)) continue;
    courses.push({ ...skill, rank: courses.length + 1 });
    if (courses.length === 3) break;
  }
  return courses;
}

module.exports = { rankCourses };
