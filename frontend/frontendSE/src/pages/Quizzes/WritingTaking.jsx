import { useEffect, useState } from "react";
import {
  useNavigate,
  useParams,
  useLocation,
} from "react-router-dom";
//import "./WritingTaking.css";

export default function WritingTaking() {
  const { assessmentId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();

  const backTo =
    location.state?.backTo || "/";

  // ============================================================
  // If this exists, learner is resuming an existing attempt.
  // If it does not exist, learner is starting a new attempt.
  // ============================================================
  const attemptId =
    location.state?.attemptId;

  const [attempt, setAttempt] = useState(null);
  const [answer, setAnswer] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  // ============================================================
  // Load Writing Assessment
  //
  // NEW attempt:
  // POST /assessments/:assessmentId/attempts
  //
  // Existing attempt:
  // GET /assessments/attempts/:attemptId
  // ============================================================

  useEffect(() => {
    async function loadWriting() {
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
                "Content-Type": "application/json",
              },
            },
          );
        }

        const result =
          await response.json();

        if (!response.ok) {
          throw new Error(
            result.message ||
              "Failed to load writing assessment.",
          );
        }

        // ========================================================
        // Store attempt
        // ========================================================

        setAttempt(result.data);

        // ========================================================
        // Find essay question
        // ========================================================

        const essayQuestion =
          result.data.questions?.find(
            (question) =>
              question.question_type ===
              "essay",
          );

        // ========================================================
        // Restore previously saved writing
        //
        // This is especially important when
        // resuming an in_progress attempt.
        // ========================================================

        if (
          essayQuestion?.text !== null &&
          essayQuestion?.text !== undefined
        ) {
          setAnswer(
            essayQuestion.text
          );
        }
      } catch (err) {
        setError(
          err.message ||
            "Something went wrong.",
        );
      } finally {
        setLoading(false);
      }
    }

    loadWriting();
  }, [assessmentId, attemptId]);

  // ============================================================
  // Save Writing Answer
  // ============================================================

  async function handleSave() {
    if (!attempt) {
      return;
    }

    const essayQuestion =
      attempt.questions?.find(
        (question) =>
          question.question_type ===
          "essay",
      );

    if (!essayQuestion) {
      setError(
        "No writing question was found.",
      );
      return;
    }

    try {
      setSaving(true);
      setError("");
      setMessage("");

      const response =
        await fetch(
          `http://localhost:3000/assessments/attempts/${attempt.id}/answers`,
          {
            method: "PUT",
            credentials: "include",
            headers: {
              "Content-Type":
                "application/json",
            },
            body: JSON.stringify({
              answers: [
                {
                  attempt_question_id:
                    essayQuestion.attempt_question_id,

                  text: answer,
                },
              ],
            }),
          },
        );

      const result =
        await response.json();

      if (!response.ok) {
        throw new Error(
          result.message ||
            "Failed to save writing.",
        );
      }

      setMessage(
        "Writing saved successfully.",
      );
    } catch (err) {
      setError(
        err.message ||
          "Failed to save writing.",
      );
    } finally {
      setSaving(false);
    }
  }

  // ============================================================
  // Submit Writing
  // ============================================================

  async function handleSubmit() {
    if (!attempt) {
      return;
    }

    const essayQuestion =
      attempt.questions?.find(
        (question) =>
          question.question_type ===
          "essay",
      );

    if (!essayQuestion) {
      setError(
        "No writing question was found.",
      );
      return;
    }

    try {
      setSubmitting(true);
      setError("");
      setMessage("");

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
              answers: [
                {
                  attempt_question_id:
                    essayQuestion.attempt_question_id,

                  text: answer,
                },
              ],
            }),
          },
        );

      const result =
        await response.json();

      if (!response.ok) {
        throw new Error(
          result.message ||
            "Failed to submit writing.",
        );
      }

      // ========================================================
      // Writing is now awaiting_grading.
      //
      // Return directly to the lesson instead of
      // opening the quiz result page.
      // ========================================================

      navigate(backTo);
    } catch (err) {
      setError(
        err.message ||
          "Failed to submit writing.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  // ============================================================
  // Loading
  // ============================================================

  if (loading) {
    return (
      <div className="writing-page-container">
        <p>
          {attemptId
            ? "Loading your writing..."
            : "Starting writing assessment..."}
        </p>
      </div>
    );
  }

  // ============================================================
  // Error
  // ============================================================

  if (error && !attempt) {
    return (
      <div className="writing-page-container">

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
  // Find Essay Question
  // ============================================================

  const essayQuestion =
    attempt.questions?.find(
      (question) =>
        question.question_type ===
        "essay",
    );

  if (!essayQuestion) {
    return (
      <div className="writing-page-container">

        <button
          type="button"
          onClick={() =>
            navigate(backTo)
          }
        >
          ← Back
        </button>

        <p>
          This assessment does not
          contain a writing question.
        </p>

      </div>
    );
  }

  return (
    <div className="writing-page-container">

      {/* ========================================================
          Back
      ======================================================== */}

      <button
        type="button"
        className="writing-back-button"
        onClick={() =>
          navigate(backTo)
        }
      >
        ← Back to lesson
      </button>

      {/* ========================================================
          Header
      ======================================================== */}

      <header className="writing-header">

        <h1>
          {attempt.title}
        </h1>

        <div className="writing-info">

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
          Error / Success Message
      ======================================================== */}

      {error && (
        <div className="writing-error">
          {error}
        </div>
      )}

      {message && (
        <div className="writing-success">
          {message}
        </div>
      )}

      {/* ========================================================
          Writing Question
      ======================================================== */}

      <div className="writing-question">

        <h2>
          Writing Task
        </h2>

        <p className="writing-question-prompt">
          {essayQuestion.prompt}
        </p>

        <textarea
          className="writing-answer-input"
          value={answer}
          onChange={(event) =>
            setAnswer(
              event.target.value
            )
          }
          placeholder="Write your answer here..."
          rows={18}
          maxLength={10000}
          disabled={
            submitting
          }
        />

        <div className="writing-character-count">
          {answer.length} / 10000
        </div>

      </div>

      {/* ========================================================
          Actions
      ======================================================== */}

      <div className="writing-actions">

        <button
          type="button"
          className="writing-save-button"
          onClick={
            handleSave
          }
          disabled={
            saving ||
            submitting
          }
        >
          {saving
            ? "Saving..."
            : "Save Writing"}
        </button>

        <button
          type="button"
          className="writing-submit-button"
          onClick={
            handleSubmit
          }
          disabled={
            saving ||
            submitting
          }
        >
          {submitting
            ? "Submitting..."
            : "Submit Writing"}
        </button>

      </div>

    </div>
  );
}