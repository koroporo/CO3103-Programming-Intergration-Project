import { useEffect, useState } from "react";
import { useNavigate, useParams, useLocation } from "react-router-dom";
import "./QuizResult.css";

export default function QuizResult() {
  const { attemptId } = useParams();
  const navigate = useNavigate();

  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const location = useLocation();
  const backTo =
  location.state?.backTo || "/";

  useEffect(() => {
    async function fetchResult() {
      try {
        const response = await fetch(
          `http://localhost:3000/assessments/attempts/${attemptId}/result`,
          {
            method: "GET",
            credentials: "include",
          },
        );

        const data = await response.json();

        if (!response.ok) {
          throw new Error(
            data.message || "Failed to load quiz result.",
          );
        }

        setResult(data.data);
      } catch (err) {
        setError(
          err.message || "Something went wrong.",
        );
      } finally {
        setLoading(false);
      }
    }

    fetchResult();
  }, [attemptId]);

  if (loading) {
    return (
      <div className="quiz-result-page">
        <p>Loading result...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="quiz-result-page">
        <button
          type="button"
        onClick={() => navigate(`/`)}
        >
          ← Back
        </button>

        <p>{error}</p>
      </div>
    );
  }

  if (!result) {
    return null;
  }

  const score = Number(result.score);
  const maxPoints = Number(result.max_points);
  const percentage =
    maxPoints > 0
      ? (score / maxPoints) * 100
      : 0;

  return (
    <div className="quiz-result-page">

      <button
        type="button"
        className="quiz-result-back-button"
        onClick={() => navigate(backTo)}
      >
        ← Back
      </button>

      <div className="quiz-result-header">
        <h1>{result.title}</h1>

        <p className="quiz-result-status">
          {result.is_passed
            ? "Passed"
            : "Not Passed"}
        </p>

        <div className="quiz-score">
          <div className="quiz-score-number">
            {score} / {maxPoints}
          </div>

          <div className="quiz-score-percentage">
            {percentage.toFixed(0)}%
          </div>
        </div>

        <p>
          Passing score:{" "}
          {Number(result.passing_percent).toFixed(0)}%
        </p>

        <p>
          Attempt #{result.attempt_number}
        </p>
      </div>

      <div className="quiz-result-questions">

        <h2>Question Results</h2>

        {result.questions.map(
          (question, index) => (
            <div
              key={question.position}
              className="quiz-result-question"
            >

              <div className="quiz-result-question-header">
                <h3>
                  Question {index + 1}
                </h3>

                <span
                  className={
                    question.is_correct
                      ? "correct"
                      : "incorrect"
                  }
                >
                  {question.is_correct
                    ? "Correct"
                    : "Incorrect"}
                </span>
              </div>

              <p className="quiz-result-prompt">
                {question.prompt}
              </p>

              <div className="quiz-result-options">

                {question.options.map(
                  (option) => {

                    const isSelected =
                      option.is_selected;

                    const isCorrect =
                      option.is_correct;

                    let className =
                      "quiz-result-option";

                    if (isCorrect) {
                      className +=
                        " correct-option";
                    }

                    if (
                      isSelected &&
                      !isCorrect
                    ) {
                      className +=
                        " wrong-option";
                    }

                    if (isSelected) {
                      className +=
                        " selected-option";
                    }

                    return (
                      <div
                        key={option.id}
                        className={className}
                      >
                        <span>
                          {option.text}
                        </span>

                        <div className="quiz-result-option-label">

                          {isSelected && (
                            <span>
                              Your answer
                            </span>
                          )}

                          {isCorrect && (
                            <span>
                              Correct answer
                            </span>
                          )}

                        </div>
                      </div>
                    );
                  },
                )}

              </div>

              <div className="quiz-question-score">
                Score:{" "}
                {Number(
                  question.awarded_points,
                ).toFixed(2)}
                {" / "}
                {Number(
                  question.max_points,
                ).toFixed(2)}
              </div>
              {question.explanation && (
                <p className="quiz-question-explanation">
                  <strong>Explanation:</strong> {question.explanation}
                </p>
              )}

            </div>
          ),
        )}

      </div>

    </div>
  );
}