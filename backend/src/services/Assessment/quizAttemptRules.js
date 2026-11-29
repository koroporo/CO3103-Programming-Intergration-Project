function parseJson(value) {
  return typeof value === "string" ? JSON.parse(value) : value;
}

async function gradeAttempt(client, attemptId) {
  const questionsResult = await client.query(
    `
    SELECT
      aq.id,
      aq.max_points,
      aq.answer_key_snapshot,
      aa.answer_payload
    FROM attempt_questions aq
    LEFT JOIN attempt_answers aa
      ON aa.attempt_question_id = aq.id
    WHERE aq.attempt_id = $1
    ORDER BY aq.position
    `,
    [attemptId]
  );

  const questions = questionsResult.rows;

  const answers = new Map();

  for (const question of questions) {
    if (question.answer_payload) {
      answers.set(
        String(question.id),
        parseJson(question.answer_payload)
      );
    }
  }

  const gradedQuestions = questions.map((question) => {
    const payload = answers.get(String(question.id));

    const selectedOptionId = payload?.selected_option_id
      ? String(payload.selected_option_id)
      : null;

    const answerKey = parseJson(question.answer_key_snapshot);
    const correctOptionId = String(
      answerKey.correctOptionId
    );

    const maxPoints = Number(question.max_points);

    const isCorrect =
      selectedOptionId === correctOptionId;

    return {
      id: String(question.id),
      selectedOptionId,
      correctOptionId,
      awardedPoints: isCorrect ? maxPoints : 0,
      maxPoints
    };
  });

  const score = gradedQuestions.reduce(
    (total, question) =>
      total + question.awardedPoints,
    0
  );

  const maxPoints = gradedQuestions.reduce(
    (total, question) =>
      total + question.maxPoints,
    0
  );

  return {
    questions: gradedQuestions,
    score,
    maxPoints
  };
}

module.exports = { gradeAttempt };
