const test = require("node:test");
const assert = require("node:assert/strict");
const { rankCourses } = require("../src/services/Course/courseRecommendationRanking");

function candidate(courseId, skill, band) {
  return {
    course_id: courseId,
    skill_code: skill,
    initial_band: band,
    target_skill: "listening",
    target_band: 6.5,
    estimated_band: 5.5,
    ability_rating: null,
    difficulty_rating: 0,
    rating_before: null,
    rating_after: null,
  };
}

test("changing the learner's goal changes the first recommendation", () => {
  const courses = [candidate("1", "reading", 6.5), candidate("2", "listening", 6.5)];
  assert.equal(rankCourses(courses)[0].course_id, "2");

  const readingGoal = courses.map(course => ({ ...course, target_skill: "reading" }));
  assert.equal(rankCourses(readingGoal)[0].course_id, "1");
});

test("a course with two skills occupies one place in the top three", () => {
  const ranked = rankCourses([
    candidate("1", "reading", 6.0),
    candidate("1", "listening", 6.5),
    candidate("2", "listening", 6.0),
    candidate("3", "reading", 6.5),
    candidate("4", "reading", 5.5),
  ]);
  assert.deepEqual(ranked.map(course => course.course_id), ["1", "2", "3"]);
  assert.equal(ranked[0].skill_code, "listening");
});
