import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

const API_BASE_URL = "http://localhost:3000";

const createEmptyQuestion = () => ({
  prompt: "",
  options: [
    { text: "", is_correct: false },
    { text: "", is_correct: false },
    { text: "", is_correct: false },
    { text: "", is_correct: false },
  ],
});

function LessonQuizBuilder() {
  const navigate = useNavigate();
  const { courseId, lessonId } = useParams();

  const [title, setTitle] = useState("");
  const [timeLimitMinutes, setTimeLimitMinutes] = useState(30);
  const [maxAttempts, setMaxAttempts] = useState(3);
  const [passingPercent, setPassingPercent] = useState(70);

  const [questions, setQuestions] = useState([
    createEmptyQuestion(),
  ]);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // DeBUG

console.log("courseId:", courseId);
console.log("lessonId:", lessonId);
console.log("Number(courseId):", Number(courseId));
  // --------------------------------------------------
  // Question handling
  // --------------------------------------------------

  const addQuestion = () => {
    setQuestions((prev) => [
      ...prev,
      createEmptyQuestion(),
    ]);
  };

  const removeQuestion = (questionIndex) => {
    setQuestions((prev) =>
      prev.filter((_, index) => index !== questionIndex)
    );
  };

  const updateQuestionPrompt = (questionIndex, value) => {
    setQuestions((prev) =>
      prev.map((question, index) =>
        index === questionIndex
          ? {
              ...question,
              prompt: value,
            }
          : question
      )
    );
  };

  const updateOptionText = (
    questionIndex,
    optionIndex,
    value
  ) => {
    setQuestions((prev) =>
      prev.map((question, qIndex) => {
        if (qIndex !== questionIndex) {
          return question;
        }

        return {
          ...question,
          options: question.options.map(
            (option, oIndex) =>
              oIndex === optionIndex
                ? {
                    ...option,
                    text: value,
                  }
                : option
          ),
        };
      })
    );
  };

  const selectCorrectOption = (
    questionIndex,
    optionIndex
  ) => {
    setQuestions((prev) =>
      prev.map((question, qIndex) => {
        if (qIndex !== questionIndex) {
          return question;
        }

        return {
          ...question,
          options: question.options.map(
            (option, oIndex) => ({
              ...option,
              is_correct:
                oIndex === optionIndex,
            })
          ),
        };
      })
    );
  };

  // --------------------------------------------------
  // Validation
  // --------------------------------------------------

  const validateQuiz = () => {
    if (!title.trim()) {
      return "Quiz title is required.";
    }

    if (
      !Number.isInteger(Number(timeLimitMinutes)) ||
      Number(timeLimitMinutes) <= 0
    ) {
      return "Time limit must be greater than 0.";
    }

    if (
      !Number.isInteger(Number(maxAttempts)) ||
      Number(maxAttempts) <= 0
    ) {
      return "Maximum attempts must be greater than 0.";
    }

    if (
      Number(passingPercent) < 0 ||
      Number(passingPercent) > 100
    ) {
      return "Passing percentage must be between 0 and 100.";
    }

    if (questions.length === 0) {
      return "At least one question is required.";
    }

    for (let i = 0; i < questions.length; i++) {
      const question = questions[i];

      if (!question.prompt.trim()) {
        return `Question ${i + 1} must have a prompt.`;
      }

      for (let j = 0; j < question.options.length; j++) {
        if (!question.options[j].text.trim()) {
          return `Question ${i + 1}, option ${
            j + 1
          } is required.`;
        }
      }

      const correctCount =
        question.options.filter(
          (option) => option.is_correct
        ).length;

      if (correctCount !== 1) {
        return `Question ${
          i + 1
        } must have exactly one correct answer.`;
      }
    }

    return null;
  };

  // --------------------------------------------------
  // Create quiz
  // --------------------------------------------------

  const handleCreateQuiz = async () => {
  setError("");
  setSuccess("");

  const validationError = validateQuiz();

  if (validationError) {
    setError(validationError);
    return;
  }

  const payload = {
    title: title.trim(),

    course_id: Number(courseId),

    lesson_id: Number(lessonId),

    time_limit_seconds:
      Number(timeLimitMinutes) * 60,

    max_attempts: Number(maxAttempts),

    passing_percent: Number(passingPercent),

    questions: questions.map((question) => ({
      prompt: question.prompt.trim(),

      options: question.options.map((option) => ({
        text: option.text.trim(),
        is_correct: option.is_correct,
      })),
    })),
  };

  try {
    setIsSubmitting(true);

    const response = await fetch(
      `${API_BASE_URL}/assessments/`,
      {
        method: "POST",

        headers: {
          "Content-Type": "application/json",
        },

        credentials: "include",

        body: JSON.stringify(payload),
      }
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(
        data.message || "Failed to create quiz."
      );
    }

    setSuccess("Quiz created successfully.");

    setTimeout(() => {
      navigate(`/course-manager/${courseId}`);
    }, 700);
  } catch (err) {
    setError(
      err.message ||
        "Something went wrong while creating the quiz."
    );
  } finally {
    setIsSubmitting(false);
  }
};

  return (
    <div className="lesson-quiz-builder">
      {/* Header */}

      <div className="quiz-builder-header">
        <div>
          <button
            type="button"
            className="back-button"
            onClick={() =>
              navigate(
                `/course-manager/${courseId}`
              )
            }
          >
            ← Back
          </button>

          <h1>Create Lesson Quiz</h1>

          <p>
            Create a multiple-choice quiz for this
            lesson.
          </p>
        </div>

        <button
          type="button"
          className="create-quiz-button"
          onClick={handleCreateQuiz}
          disabled={isSubmitting}
        >
          {isSubmitting
            ? "Creating..."
            : "Create Quiz"}
        </button>
      </div>

      {/* Error */}

      {error && (
        <div className="quiz-error">
          {error}
        </div>
      )}

      {/* Success */}

      {success && (
        <div className="quiz-success">
          {success}
        </div>
      )}

      {/* Quiz information */}

      <section className="quiz-info-card">
        <h2>Quiz Information</h2>

        <div className="form-group">
          <label htmlFor="quiz-title">
            Quiz Title
          </label>

          <input
            id="quiz-title"
            type="text"
            value={title}
            onChange={(e) =>
              setTitle(e.target.value)
            }
            placeholder="e.g. Vocabulary Lesson 1 Quiz"
            maxLength={250}
          />
        </div>

        <div className="quiz-settings">
          <div className="form-group">
            <label htmlFor="time-limit">
              Time Limit (minutes)
            </label>

            <input
              id="time-limit"
              type="number"
              min="1"
              value={timeLimitMinutes}
              onChange={(e) =>
                setTimeLimitMinutes(
                  e.target.value
                )
              }
            />
          </div>

          <div className="form-group">
            <label htmlFor="max-attempts">
              Maximum Attempts
            </label>

            <input
              id="max-attempts"
              type="number"
              min="1"
              value={maxAttempts}
              onChange={(e) =>
                setMaxAttempts(
                  e.target.value
                )
              }
            />
          </div>

          <div className="form-group">
            <label htmlFor="passing-percent">
              Passing Percentage
            </label>

            <input
              id="passing-percent"
              type="number"
              min="0"
              max="100"
              value={passingPercent}
              onChange={(e) =>
                setPassingPercent(
                  e.target.value
                )
              }
            />
          </div>
        </div>
      </section>

      {/* Questions */}

      <section className="questions-section">
        <div className="questions-header">
          <div>
            <h2>Questions</h2>

            <p>
              Each question must contain exactly
              four options and one correct answer.
            </p>
          </div>

          <span className="question-count">
            {questions.length} question
            {questions.length !== 1
              ? "s"
              : ""}
          </span>
        </div>

        {questions.map(
          (question, questionIndex) => (
            <div
              className="question-card"
              key={questionIndex}
            >
              <div className="question-card-header">
                <h3>
                  Question{" "}
                  {questionIndex + 1}
                </h3>

                {questions.length > 1 && (
                  <button
                    type="button"
                    className="remove-question-button"
                    onClick={() =>
                      removeQuestion(
                        questionIndex
                      )
                    }
                  >
                    Remove
                  </button>
                )}
              </div>

              <div className="form-group">
                <label>
                  Question
                </label>

                <textarea
                  value={question.prompt}
                  onChange={(e) =>
                    updateQuestionPrompt(
                      questionIndex,
                      e.target.value
                    )
                  }
                  placeholder="Enter the question..."
                  rows={3}
                />
              </div>

              <div className="options-section">
                <label>
                  Options
                </label>

                {question.options.map(
                  (
                    option,
                    optionIndex
                  ) => (
                    <div
                      className={`option-row ${
                        option.is_correct
                          ? "correct-option"
                          : ""
                      }`}
                      key={optionIndex}
                    >
                      <input
                        type="radio"
                        name={`correct-answer-${questionIndex}`}
                        checked={
                          option.is_correct
                        }
                        onChange={() =>
                          selectCorrectOption(
                            questionIndex,
                            optionIndex
                          )
                        }
                        title="Mark as correct answer"
                      />

                      <span className="option-label">
                        {String.fromCharCode(
                          65 +
                            optionIndex
                        )}
                      </span>

                      <input
                        type="text"
                        value={
                          option.text
                        }
                        onChange={(e) =>
                          updateOptionText(
                            questionIndex,
                            optionIndex,
                            e.target.value
                          )
                        }
                        placeholder={`Option ${
                          optionIndex +
                          1
                        }`}
                      />

                      {option.is_correct && (
                        <span className="correct-label">
                          Correct
                        </span>
                      )}
                    </div>
                  )
                )}
              </div>
            </div>
          )
        )}

        <button
          type="button"
          className="add-question-button"
          onClick={addQuestion}
        >
          + Add Question
        </button>
      </section>

      {/* Bottom action */}

      <div className="quiz-builder-footer">
        <button
          type="button"
          className="cancel-button"
          onClick={() =>
            navigate(
              `/course-manager/${courseId}`
            )
          }
        >
          Cancel
        </button>

        <button
          type="button"
          className="create-quiz-button"
          onClick={handleCreateQuiz}
          disabled={isSubmitting}
        >
          {isSubmitting
            ? "Creating..."
            : "Create Quiz"}
        </button>
      </div>
    </div>
  );
}

export default LessonQuizBuilder;