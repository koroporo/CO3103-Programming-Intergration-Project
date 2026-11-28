import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import "./QuizTaking.css";

export default function QuizTaking() {
  const { assessmentId } = useParams();
  const navigate = useNavigate();

  const [attempt, setAttempt] = useState(null);
  const [answers, setAnswers] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    async function startQuiz() {
      try {
        const response = await fetch(
          `http://localhost:3000/assessments/${assessmentId}/attempts`,
          {
            method: "POST",
            credentials: "include",
            headers: {
              "Content-Type": "application/json",
            },
          },
        );

        const result = await response.json();

        if (!response.ok) {
          throw new Error(
            result.message || "Failed to start assessment.",
          );
        }

        setAttempt(result.data);
      } catch (err) {
        setError(err.message || "Something went wrong.");
      } finally {
        setLoading(false);
      }
    }

    startQuiz();
  }, [assessmentId]);

  function handleAnswer(attemptQuestionId, optionId) {
    setAnswers((previous) => ({
      ...previous,
      [attemptQuestionId]: optionId,
    }));
  }

  async function handleSubmit() {
    try {
      setError("");

      const submittedAnswers = attempt.questions.map(
        (question) => ({
          attempt_question_id:
            question.attempt_question_id,

          selected_option_id:
            answers[question.attempt_question_id]
              ? String(
                  answers[question.attempt_question_id]
                )
              : null,
        }),
      );

      const response = await fetch(
        `http://localhost:3000/assessments/attempts/${attempt.id}/submit`,
        {
          method: "POST",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            answers: submittedAnswers,
          }),
        },
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.message || "Failed to submit quiz.",
        );
      }

      navigate(
        `/assessments/attempts/${attempt.id}/result`,
      );
    } catch (err) {
      setError(
        err.message || "Failed to submit quiz.",
      );
    }
  }

  if (loading) {
    return (
      <div className="quiz-page-container">
        <p>Starting quiz...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="quiz-page-container">
        <button
          type="button"
          onClick={() => navigate(-1)}
        >
          ← Back
        </button>

        <p>{error}</p>
      </div>
    );
  }

  if (!attempt) {
    return null;
  }

  return (
    <div className="quiz-page-container">

      <button
        type="button"
        className="quiz-back-button"
        onClick={() => navigate(-1)}
      >
        ← Back to lesson
      </button>

      <header className="quiz-header">
        <h1>Quiz</h1>

        <div className="quiz-info">
          <span>
            Time limit:{" "}
            {attempt.time_limit_seconds
              ? `${Math.floor(
                  attempt.time_limit_seconds / 60,
                )} minutes`
              : "No limit"}
          </span>

          <span>
            Passing score: {attempt.passing_percent}%
          </span>

          <span>
            Attempt: {attempt.attempt_number}
          </span>
        </div>
      </header>

      <div className="quiz-questions">

        {attempt.questions.map((question, index) => (
          <div
            key={question.attempt_question_id}
            className="quiz-question"
          >
            <h2>
              Question {index + 1}
            </h2>

            <p className="quiz-question-prompt">
              {question.prompt}
            </p>

            <div className="quiz-options">
              {question.options.map((option) => (
                <label
                  key={option.id}
                  className="quiz-option"
                >
                  <input
                    type="radio"
                    name={`question-${question.attempt_question_id}`}
                    value={option.id}
                    checked={
                      String(
                        answers[
                          question.attempt_question_id
                        ],
                      ) === String(option.id)
                    }
                    onChange={() =>
                      handleAnswer(
                        question.attempt_question_id,
                        option.id,
                      )
                    }
                  />

                  <span>{option.text}</span>
                </label>
              ))}
            </div>
          </div>
        ))}

      </div>

      <button
        type="button"
        className="quiz-submit-button"
        onClick={handleSubmit}
      >
        Submit Quiz
      </button>

    </div>
  );
}