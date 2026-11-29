import { useEffect, useState } from "react";
import {
  useNavigate,
  useParams,
  useLocation,
} from "react-router-dom";
import "./QuizTaking.css";

export default function QuizTaking() {
  const { assessmentId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();

  const backTo =
    location.state?.backTo || "/";

  // ============================================================
  // Existing attempt ID
  //
  // If present:
  //     Resume existing attempt
  //
  // If not present:
  //     Start a new attempt
  // ============================================================

  const attemptId =
    location.state?.attemptId;

  const [attempt, setAttempt] = useState(null);
  const [answers, setAnswers] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // ============================================================
  // Load Quiz
  // ============================================================

  useEffect(() => {
    async function loadQuiz() {
      try {
        let response;

        // ========================================================
        // RESUME EXISTING ATTEMPT
        // ========================================================

        if (attemptId) {
          response = await fetch(
            `http://localhost:3000/assessments/attempts/${attemptId}`,
            {
              method: "GET",
              credentials: "include",
            },
          );
        }

        // ========================================================
        // START NEW ATTEMPT
        // ========================================================

        else {
          response = await fetch(
            `http://localhost:3000/assessments/${assessmentId}/attempts`,
            {
              method: "POST",
              credentials: "include",
              headers: {
                "Content-Type":
                  "application/json",
              },
            },
          );
        }

        const result =
          await response.json();

        if (!response.ok) {
          throw new Error(
            result.message ||
              "Failed to load assessment.",
          );
        }

        // ========================================================
        // Make sure questions is always an array
        //
        // Your UI uses:
        //
        //     attempt.questions.map(...)
        //
        // so normalize it here.
        // ========================================================

        const loadedAttempt =
          result.data;

        const normalizedAttempt = {
          ...loadedAttempt,
          questions:
            Array.isArray(
              loadedAttempt.questions
            )
              ? loadedAttempt.questions
              : [],
        };

        setAttempt(
          normalizedAttempt
        );

        // ========================================================
        // Restore existing answers
        //
        // When resuming a quiz, the backend may return
        // selected_option_id for each question.
        // ========================================================

        const restoredAnswers = {};

        for (
          const question of
            normalizedAttempt.questions
        ) {
          if (
            question.selected_option_id !==
              null &&
            question.selected_option_id !==
              undefined
          ) {
            restoredAnswers[
              question.attempt_question_id
            ] =
              question.selected_option_id;
          }
        }

        setAnswers(
          restoredAnswers
        );
      } catch (err) {
        setError(
          err.message ||
            "Something went wrong.",
        );
      } finally {
        setLoading(false);
      }
    }

    loadQuiz();
  }, [assessmentId, attemptId]);

  // ============================================================
  // Handle Answer
  // ============================================================

  function handleAnswer(
    attemptQuestionId,
    optionId,
  ) {
    setAnswers(
      (previous) => ({
        ...previous,
        [attemptQuestionId]:
          optionId,
      }),
    );
  }

  // ============================================================
  // Submit Quiz
  // ============================================================

  async function handleSubmit() {
    if (!attempt) {
      return;
    }

    try {
      setError("");

      const questions =
        Array.isArray(
          attempt.questions
        )
          ? attempt.questions
          : [];

      const submittedAnswers =
        questions.map(
          (question) => ({
            attempt_question_id:
              question.attempt_question_id,

            selected_option_id:
              answers[
                question.attempt_question_id
              ]
                ? String(
                    answers[
                      question
                        .attempt_question_id
                    ],
                  )
                : null,
          }),
        );

      const response =
        await fetch(
          `http://localhost:3000/assessments/attempts/${attempt.id}/submit`,
          {
            method: "POST",
            credentials: "include",
            headers: {
              "Content-Type":
                "application/json",
            },
            body: JSON.stringify({
              answers:
                submittedAnswers,
            }),
          },
        );

      const result =
        await response.json();

      if (!response.ok) {
        throw new Error(
          result.message ||
            "Failed to submit quiz.",
        );
      }

      // ========================================================
      // Quiz is submitted successfully.
      // Go to result page.
      // ========================================================

      navigate(
        `/assessments/attempts/${attempt.id}/result`,
        {
          state: {
            backTo,
          },
        },
      );
    } catch (err) {
      setError(
        err.message ||
          "Failed to submit quiz.",
      );
    }
  }

  // ============================================================
  // Loading
  // ============================================================

  if (loading) {
    return (
      <div className="quiz-page-container">
        <p>
          {attemptId
            ? "Loading your quiz..."
            : "Starting quiz..."}
        </p>
      </div>
    );
  }

  // ============================================================
  // Error
  // ============================================================

  if (error && !attempt) {
    return (
      <div className="quiz-page-container">

        <button
          type="button"
          onClick={() =>
            navigate(backTo)
          }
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

  // ============================================================
  // Make rendering safe
  // ============================================================

  const questions =
    Array.isArray(
      attempt.questions
    )
      ? attempt.questions
      : [];

  return (
    <div className="quiz-page-container">

      {/* ========================================================
          Back
      ======================================================== */}

      <button
        type="button"
        className="quiz-back-button"
        onClick={() =>
          navigate(backTo)
        }
      >
        ← Back to lesson
      </button>

      {/* ========================================================
          Header
      ======================================================== */}

      <header className="quiz-header">

        <h1>
          Quiz
        </h1>

        <div className="quiz-info">

          <span>
            Time limit:{" "}
            {attempt.time_limit_seconds
              ? `${Math.floor(
                  attempt.time_limit_seconds /
                    60,
                )} minutes`
              : "No limit"}
          </span>

          <span>
            Passing score:{" "}
            {attempt.passing_percent}%
          </span>

          <span>
            Attempt:{" "}
            {attempt.attempt_number}
          </span>

        </div>

      </header>

      {/* ========================================================
          Error message
      ======================================================== */}

      {error && (
        <div className="quiz-error">
          {error}
        </div>
      )}

      {/* ========================================================
          Questions
      ======================================================== */}

      <div className="quiz-questions">

        {questions.map(
          (
            question,
            index,
          ) => (

            <div
              key={
                question.attempt_question_id
              }
              className="quiz-question"
            >

              <h2>
                Question{" "}
                {index + 1}
              </h2>

              <p className="quiz-question-prompt">
                {
                  question.prompt
                }
              </p>

              <div className="quiz-options">

                {Array.isArray(
                  question.options
                ) &&
                question.options.map(
                  (
                    option,
                  ) => (

                    <label
                      key={
                        option.id
                      }
                      className="quiz-option"
                    >

                      <input
                        type="radio"
                        name={`question-${question.attempt_question_id}`}
                        value={
                          option.id
                        }
                        checked={
                          String(
                            answers[
                              question
                                .attempt_question_id
                            ],
                          ) ===
                          String(
                            option.id,
                          )
                        }
                        onChange={() =>
                          handleAnswer(
                            question.attempt_question_id,
                            option.id,
                          )
                        }
                      />

                      <span>
                        {
                          option.text
                        }
                      </span>

                    </label>

                  )
                )}

              </div>

            </div>

          )
        )}

      </div>

      {/* ========================================================
          Submit
      ======================================================== */}

      <button
        type="button"
        className="quiz-submit-button"
        onClick={
          handleSubmit
        }
      >
        Submit Quiz
      </button>

    </div>
  );
}