import React, { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

function createEmptyQuestion(type) {
  if (type === "writing") {
    return {
      prompt: "",
      skill_id: null
    };
  }

  return {
    prompt: "",
    skill_id: null,
    options: [
      { text: "", is_correct: false },
      { text: "", is_correct: false },
      { text: "", is_correct: false },
      { text: "", is_correct: false }
    ]
  };
}

export default function AssessmentBuilder() {
  const navigate = useNavigate();
  const { courseId, lessonId } = useParams();

  // --------------------------------------------------
  // Assessment type
  // --------------------------------------------------

  const [assessmentType, setAssessmentType] = useState("quiz");
  const [isFinal, setIsFinal] = useState(false);

  // --------------------------------------------------
  // Common fields
  // --------------------------------------------------

  const [title, setTitle] = useState("");
  const [timeLimitMinutes, setTimeLimitMinutes] = useState(30);
  const [maxAttempts, setMaxAttempts] = useState(3);
  const [passingPercent, setPassingPercent] = useState(70);

  // Optional deadline
  const [dueAt, setDueAt] = useState("");

  // --------------------------------------------------
  // Questions
  // --------------------------------------------------

  const [questions, setQuestions] = useState([
    createEmptyQuestion("quiz")
  ]);

  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  // --------------------------------------------------
  // Change assessment type
  // --------------------------------------------------

  const handleTypeChange = (type) => {
    setAssessmentType(type);

    // Replace existing questions with the correct structure
    setQuestions([
      createEmptyQuestion(type)
    ]);
  };

  // --------------------------------------------------
  // Question helpers
  // --------------------------------------------------

  const updateQuestionPrompt = (questionIndex, value) => {
    setQuestions((prev) =>
      prev.map((question, index) =>
        index === questionIndex
          ? { ...question, prompt: value }
          : question
      )
    );
  };

  const addQuestion = () => {
    setQuestions((prev) => [
      ...prev,
      createEmptyQuestion(assessmentType)
    ]);
  };

  const removeQuestion = (questionIndex) => {
    setQuestions((prev) =>
      prev.filter((_, index) => index !== questionIndex)
    );
  };

  // --------------------------------------------------
  // MCQ option helpers
  // --------------------------------------------------

  const updateOptionText = (
    questionIndex,
    optionIndex,
    value
  ) => {
    setQuestions((prev) =>
      prev.map((question, index) => {
        if (index !== questionIndex) {
          return question;
        }

        return {
          ...question,
          options: question.options.map((option, index) =>
            index === optionIndex
              ? { ...option, text: value }
              : option
          )
        };
      })
    );
  };

  const selectCorrectOption = (
    questionIndex,
    optionIndex
  ) => {
    setQuestions((prev) =>
      prev.map((question, index) => {
        if (index !== questionIndex) {
          return question;
        }

        return {
          ...question,
          options: question.options.map(
            (option, index) => ({
              ...option,
              is_correct: index === optionIndex
            })
          )
        };
      })
    );
  };

  // --------------------------------------------------
  // Validation
  // --------------------------------------------------

  const validateForm = () => {
    if (!title.trim()) {
      return "Title is required.";
    }

    if (
      !Number.isInteger(Number(timeLimitMinutes)) ||
      Number(timeLimitMinutes) < 1
    ) {
      return "Time limit must be at least 1 minute.";
    }

    if (
      !Number.isInteger(Number(maxAttempts)) ||
      Number(maxAttempts) < 1
    ) {
      return "Maximum attempts must be at least 1.";
    }

    if (
      Number(passingPercent) < 0 ||
      Number(passingPercent) > 100
    ) {
      return "Passing percentage must be between 0 and 100.";
    }

    if (
      !Array.isArray(questions) ||
      questions.length === 0
    ) {
      return "At least one question is required.";
    }

    for (let i = 0; i < questions.length; i++) {
      const question = questions[i];

      if (!question.prompt.trim()) {
        return `Question ${i + 1} must have a prompt.`;
      }

      // MCQ validation
      if (assessmentType === "quiz") {
        if (
          !Array.isArray(question.options) ||
          question.options.length !== 4
        ) {
          return `Question ${i + 1} must have exactly four options.`;
        }

        for (let j = 0; j < question.options.length; j++) {
          if (!question.options[j].text.trim()) {
            return `Option ${String.fromCharCode(65 + j)} in question ${
              i + 1
            } is required.`;
          }
        }

        const correctCount =
          question.options.filter(
            (option) => option.is_correct
          ).length;

        if (correctCount !== 1) {
          return `Question ${i + 1} must have exactly one correct option.`;
        }
      }
    }

    return null;
  };

  // --------------------------------------------------
  // Submit
  // --------------------------------------------------

  const handleSubmit = async (event) => {
    event.preventDefault();

    setError("");

    const validationError = validateForm();

    if (validationError) {
      setError(validationError);
      return;
    }

    setSaving(true);

    try {
      const isQuiz = assessmentType === "quiz";

      const payload = {
        title: title.trim(),

        course_id: Number(courseId),
        lesson_id: Number(lessonId),

        purpose: isQuiz
          ? "lesson_quiz"
          : "assignment",
        is_final: isFinal,
        response_mode: isQuiz
          ? "quiz"
          : "file",

        time_limit_seconds:
          Number(timeLimitMinutes) * 60,

        max_attempts: Number(maxAttempts),

        passing_percent:
          Number(passingPercent),

        due_at:
          dueAt.trim() !== ""
            ? new Date(dueAt).toISOString()
            : null,

        questions: questions.map((question) => {
          if (isQuiz) {
            return {
              prompt: question.prompt.trim(),

              skill_id:
                question.skill_id ?? null,

              options: question.options.map(
                (option) => ({
                  text: option.text.trim(),
                  is_correct: option.is_correct
                })
              )
            };
          }

          return {
            prompt: question.prompt.trim(),

            skill_id:
              question.skill_id ?? null
          };
        })
      };

      const response = await fetch(
  "http://localhost:3000/assessments/",
  {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    credentials: "include",
    body: JSON.stringify(payload)
  }
);

      const result = await response.json();

      //debug
      console.log("Status:", response.status);
      console.log("Response:", result);

      if (!response.ok) {
        throw new Error(
          result.message ||
            "Failed to create assessment."
        );
      }

      setTimeout(() => {
      navigate(`/course-manager/${courseId}`);
    }, 700);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="assessment-builder">

      <h1>Create Assessment</h1>

      {error && (
        <div className="error-message">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit}>

        {/* ==========================================
            ASSESSMENT TYPE
        ========================================== */}

        <section>
          <h2>Assessment Type</h2>

          <label>
            <input
              type="radio"
              name="assessmentType"
              value="quiz"
              checked={assessmentType === "quiz"}
              onChange={() =>
                handleTypeChange("quiz")
              }
            />

            MCQ / Lesson Quiz
          </label>

          <label>
            <input
              type="radio"
              name="assessmentType"
              value="writing"
              checked={assessmentType === "writing"}
              onChange={() =>
                handleTypeChange("writing")
              }
            />

            Writing Assignment
          </label>
        </section>

        {/* ==========================================
            BASIC INFORMATION
        ========================================== */}

        <section>
          <h2>
            {assessmentType === "quiz"
              ? "Quiz Information"
              : "Writing Assignment Information"}
          </h2>

          <div>
            <label>
              Title
            </label>

            <input
              type="text"
              value={title}
              onChange={(e) =>
                setTitle(e.target.value)
              }
              maxLength={250}
              placeholder={
                assessmentType === "quiz"
                  ? "e.g. Lesson 1 Quiz"
                  : "e.g. IELTS Writing Task 2"
              }
            />
          </div>

          <div>
            <label>
              Time Limit (minutes)
            </label>

            <input
              type="number"
              min="1"
              max="1440"
              value={timeLimitMinutes}
              onChange={(e) =>
                setTimeLimitMinutes(e.target.value)
              }
            />
          </div>

          <div>
            <label>
              Maximum Attempts
            </label>

            <input
              type="number"
              min="1"
              max="100"
              value={maxAttempts}
              onChange={(e) =>
                setMaxAttempts(e.target.value)
              }
            />
          </div>

          <div>
            <label>
              Passing Percentage
            </label>

            <input
              type="number"
              min="0"
              max="100"
              value={passingPercent}
              onChange={(e) =>
                setPassingPercent(e.target.value)
              }
            />
          </div>
              <div>
  <label>
    <input
      type="checkbox"
      checked={isFinal}
      onChange={(e) => setIsFinal(e.target.checked)}
    />
    This is the final assessment
  </label>
</div>
          <div>
            <label>
              Due Date (optional)
            </label>

            <input
              type="datetime-local"
              value={dueAt}
              onChange={(e) =>
                setDueAt(e.target.value)
              }
            />
          </div>
        </section>

        {/* ==========================================
            QUESTIONS
        ========================================== */}

        <section>
          <h2>
            {assessmentType === "quiz"
              ? "Quiz Questions"
              : "Writing Prompt"}
          </h2>

          {questions.map((question, questionIndex) => (
            <div
              key={questionIndex}
              className="question-card"
            >

              <div>
                <label>
                  {assessmentType === "quiz"
                    ? `Question ${questionIndex + 1}`
                    : "Writing Prompt"}
                </label>

                <textarea
                  value={question.prompt}
                  onChange={(e) =>
                    updateQuestionPrompt(
                      questionIndex,
                      e.target.value
                    )
                  }
                  maxLength={5000}
                  rows={assessmentType === "quiz" ? 3 : 8}
                  placeholder={
                    assessmentType === "quiz"
                      ? "Enter your question..."
                      : "Enter the IELTS writing task / assignment prompt..."
                  }
                />
              </div>

              {/* ======================================
                  MCQ OPTIONS
              ====================================== */}

              {assessmentType === "quiz" && (
                <div className="options">

                  <h3>Options</h3>

                  {question.options.map(
                    (option, optionIndex) => (
                      <div
                        key={optionIndex}
                        className="option-row"
                      >

                        <input
                          type="radio"
                          name={`correct-${questionIndex}`}
                          checked={
                            option.is_correct
                          }
                          onChange={() =>
                            selectCorrectOption(
                              questionIndex,
                              optionIndex
                            )
                          }
                        />

                        <input
                          type="text"
                          value={option.text}
                          onChange={(e) =>
                            updateOptionText(
                              questionIndex,
                              optionIndex,
                              e.target.value
                            )
                          }
                          placeholder={`Option ${String.fromCharCode(
                            65 + optionIndex
                          )}`}
                          maxLength={1000}
                        />

                      </div>
                    )
                  )}

                </div>
              )}

              {questions.length > 1 && (
                <button
                  type="button"
                  onClick={() =>
                    removeQuestion(questionIndex)
                  }
                >
                  Remove
                </button>
              )}

            </div>
          ))}

          {/* Only MCQ needs multiple questions */}
          {assessmentType === "quiz" && (
            <button
              type="button"
              onClick={addQuestion}
            >
              Add Question
            </button>
          )}
        </section>

        {/* ==========================================
            SUBMIT
        ========================================== */}

        <button
          type="submit"
          disabled={saving}
        >
          {saving
            ? "Creating..."
            : assessmentType === "quiz"
              ? "Create Quiz"
              : "Create Writing Assignment"}
        </button>

      </form>
    </div>
  );
}