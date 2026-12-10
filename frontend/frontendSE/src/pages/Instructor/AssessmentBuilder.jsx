import React, { useEffect, useId, useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { createAssessment } from "../../services/assessmentService";
import {
  ArrowDownIcon,
  ArrowUpIcon,
  ChevronIcon,
  CopyIcon,
  TrashIcon
} from "../Quizzes/QuizEditor/components/Icons";
import "./AssessmentBuilder.css";

const MIN_MCQ_OPTIONS = 2;
const MAX_MCQ_OPTIONS = 6;
const MAX_QUIZ_QUESTIONS = 50;

function createEmptyQuestion(type, localId) {
  if (type === "writing") {
    return {
      localId,
      prompt: "",
      skill_id: null
    };
  }

  return {
    localId,
    prompt: "",
    skill_id: null,
    explanation: "",
    options: [
      { text: "", is_correct: false },
      { text: "", is_correct: false },
      { text: "", is_correct: false },
      { text: "", is_correct: false }
    ]
  };
}

function getLocalDateTimeValue(date = new Date()) {
  date.setSeconds(0, 0);
  date.setMinutes(date.getMinutes() + 1);
  const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return localDate.toISOString().slice(0, 16);
}

function readAssessmentDraft(key) {
  try {
    const saved = window.localStorage.getItem(key);
    if (!saved) return { draft: null, error: "" };

    const draft = JSON.parse(saved);
    if (
      !draft ||
      typeof draft !== "object" ||
      !["quiz", "writing"].includes(draft.assessmentType) ||
      typeof draft.title !== "string" ||
      typeof draft.isFinal !== "boolean" ||
      typeof draft.dueAt !== "string" ||
      !["number", "string"].includes(typeof draft.timeLimitMinutes) ||
      !["number", "string"].includes(typeof draft.maxAttempts) ||
      !["number", "string"].includes(typeof draft.passingPercent) ||
      (draft.nextQuestionId !== undefined &&
        (!Number.isInteger(draft.nextQuestionId) || draft.nextQuestionId < 0)) ||
      !Array.isArray(draft.questions) ||
      draft.questions.length === 0 ||
      draft.questions.some((question) =>
        typeof question?.prompt !== "string" ||
        (draft.assessmentType === "quiz" &&
          (!Array.isArray(question.options) ||
            question.options.length < MIN_MCQ_OPTIONS ||
            question.options.length > MAX_MCQ_OPTIONS ||
            (question.explanation !== undefined &&
              typeof question.explanation !== "string") ||
            question.options.some((option) =>
              typeof option?.text !== "string" ||
              typeof option?.is_correct !== "boolean"
            )))
      ) ||
      typeof draft.savedAt !== "string" ||
      !Number.isFinite(Date.parse(draft.savedAt))
    ) {
      return {
        draft: null,
        error: "The saved draft could not be loaded because its data is invalid."
      };
    }

    return { draft, error: "" };
  } catch {
    return {
      draft: null,
      error: "The saved draft could not be read from this browser."
    };
  }
}

export default function AssessmentBuilder() {
  const navigate = useNavigate();
  const { courseId, lessonId } = useParams();
  const [searchParams] = useSearchParams();
  const draftKey = `assessment-draft:${courseId}:${lessonId}`;
  const [initialDraftResult] = useState(() => readAssessmentDraft(draftKey));
  const initialDraft = initialDraftResult.draft;
  const questionIdPrefix = useId().replace(/:/g, "");
  const questionIdSequence = useRef(
    initialDraft?.nextQuestionId ?? initialDraft?.questions?.length ?? 1
  );
  const initialType =
    initialDraft?.assessmentType ||
    (searchParams.get("type") === "writing" ? "writing" : "quiz");

  // --------------------------------------------------
  // Assessment type
  // --------------------------------------------------

  const [assessmentType, setAssessmentType] = useState(initialType);
  const [isFinal, setIsFinal] = useState(initialDraft?.isFinal ?? false);

  // --------------------------------------------------
  // Common fields
  // --------------------------------------------------

  const [title, setTitle] = useState(initialDraft?.title || "");
  const [timeLimitMinutes, setTimeLimitMinutes] = useState(
    initialDraft?.timeLimitMinutes ?? 30
  );
  const [maxAttempts, setMaxAttempts] = useState(
    initialDraft?.maxAttempts ?? 3
  );
  const [passingPercent, setPassingPercent] = useState(
    initialDraft?.passingPercent ?? 70
  );

  // Optional deadline
  const [dueAt, setDueAt] = useState(initialDraft?.dueAt || "");
  const [dueDateEnabled, setDueDateEnabled] = useState(
    Boolean(initialDraft?.dueAt)
  );

  // --------------------------------------------------
  // Questions
  // --------------------------------------------------

  const [questions, setQuestions] = useState(() => {
    if (initialDraft?.questions?.length) {
      return initialDraft.questions.map((question, index) => ({
        ...question,
        localId: question.localId || `${questionIdPrefix}-${index}`,
        ...(initialType === "quiz"
          ? { explanation: question.explanation || "" }
          : {})
      }));
    }

    return [
      createEmptyQuestion(initialType, `${questionIdPrefix}-0`)
    ];
  });
  const [previewQuestionId, setPreviewQuestionId] = useState(
    initialDraft?.questions?.[0]?.localId || `${questionIdPrefix}-0`
  );
  const [questionCountInput, setQuestionCountInput] = useState(
    String(initialDraft?.questions?.length || 1)
  );
  const [collapsedQuestions, setCollapsedQuestions] = useState(() => new Set());

  const [error, setError] = useState(initialDraftResult.error);
  const [saving, setSaving] = useState(false);
  const [showFinalConfirm, setShowFinalConfirm] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [draftSavedAt, setDraftSavedAt] = useState(
    initialDraft?.savedAt || null
  );
  const [touched, setTouched] = useState({});
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const minDueAt = getLocalDateTimeValue();

  const markDirty = () => {
    setIsDirty(true);
    setError("");
  };

  const createQuestion = (type) =>
    createEmptyQuestion(
      type,
      `${questionIdPrefix}-${questionIdSequence.current++}`
    );

  useEffect(() => {
    if (!isDirty) return undefined;

    const handleBeforeUnload = (event) => {
      event.preventDefault();
      event.returnValue = "";
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [isDirty]);

  const navigateAway = () => {
    if (
      isDirty &&
      !window.confirm("You have unsaved changes. Leave without saving your draft?")
    ) {
      return;
    }
    navigate(`/course-manager/${courseId}`);
  };

  const handleSaveDraft = () => {
    const savedAt = new Date().toISOString();
    try {
      window.localStorage.setItem(
        draftKey,
        JSON.stringify({
          assessmentType,
          title,
          timeLimitMinutes,
          maxAttempts,
          passingPercent,
          dueAt: dueDateEnabled ? dueAt : "",
          isFinal,
          questions,
          nextQuestionId: questionIdSequence.current,
          savedAt
        })
      );
      setDraftSavedAt(savedAt);
      setIsDirty(false);
      setError("");
    } catch {
      setError("Your draft could not be saved in this browser. Check available storage and try again.");
    }
  };

  // --------------------------------------------------
  // Change assessment type
  // --------------------------------------------------

  const handleTypeChange = (type) => {
    setAssessmentType(type);
    markDirty();
    setQuestionCountInput("1");

    // Replace existing questions with the correct structure
    const newQuestion = createQuestion(type);
    setQuestions([newQuestion]);
    setPreviewQuestionId(newQuestion.localId);
    setQuestionCountInput("1");
    setCollapsedQuestions(new Set());
  };

  // --------------------------------------------------
  // Question helpers
  // --------------------------------------------------

  const updateQuestionPrompt = (questionId, value) => {
    markDirty();
    setPreviewQuestionId(questionId);
    setTouched((prev) => ({ ...prev, [`prompt-${questionId}`]: true }));
    setQuestions((prev) =>
      prev.map((question) =>
        question.localId === questionId
          ? { ...question, prompt: value }
          : question
      )
    );
  };

  const applyQuestionCount = () => {
    const targetCount = Number(questionCountInput);
    if (
      !Number.isInteger(targetCount) ||
      targetCount < 1 ||
      targetCount > MAX_QUIZ_QUESTIONS ||
      targetCount === questions.length
    ) {
      return;
    }

    if (targetCount < questions.length) {
      const removedQuestions = questions.slice(targetCount);
      const hasContent = removedQuestions.some(
        (question) =>
          question.prompt.trim() ||
          question.explanation?.trim() ||
          question.options?.some((option) => option.text.trim() || option.is_correct)
      );
      if (
        hasContent &&
        !window.confirm(
          `Reducing the total to ${targetCount} will remove ${removedQuestions.length} question${removedQuestions.length === 1 ? "" : "s"} and their content. Continue?`
        )
      ) {
        setQuestionCountInput(String(questions.length));
        return;
      }

      markDirty();
      const retainedQuestions = questions.slice(0, targetCount);
      setQuestions(retainedQuestions);
      if (!retainedQuestions.some((question) => question.localId === previewQuestionId)) {
        setPreviewQuestionId(retainedQuestions[0].localId);
      }
      const retainedIds = new Set(retainedQuestions.map((question) => question.localId));
      setCollapsedQuestions((previous) =>
        new Set([...previous].filter((questionId) => retainedIds.has(questionId)))
      );
    } else {
      markDirty();
      const newQuestions = Array.from(
        { length: targetCount - questions.length },
        () => createQuestion(assessmentType)
      );
      setQuestions((previous) => [...previous, ...newQuestions]);
      setPreviewQuestionId(newQuestions[0].localId);
    }

    setQuestionCountInput(String(targetCount));
  };

  const removeQuestion = (questionId) => {
    markDirty();
    setQuestionCountInput(String(questions.length - 1));
    if (previewQuestionId === questionId) {
      const nextPreviewQuestion = questions.find((question) => question.localId !== questionId);
      if (nextPreviewQuestion) setPreviewQuestionId(nextPreviewQuestion.localId);
    }
    setQuestions((prev) =>
      prev.filter((question) => question.localId !== questionId)
    );
    setCollapsedQuestions((prev) => {
      const next = new Set(prev);
      next.delete(questionId);
      return next;
    });
  };

  const duplicateQuestion = (questionId) => {
    if (questions.length >= MAX_QUIZ_QUESTIONS) return;
    markDirty();
    setQuestionCountInput(String(questions.length + 1));
    const duplicateId = `${questionIdPrefix}-${questionIdSequence.current++}`;
    setPreviewQuestionId(duplicateId);
    setQuestions((prev) => {
      const index = prev.findIndex((question) => question.localId === questionId);
      if (index < 0) return prev;
      const duplicate = {
        ...prev[index],
        localId: duplicateId,
        options: prev[index].options?.map((option) => ({ ...option }))
      };
      return [
        ...prev.slice(0, index + 1),
        duplicate,
        ...prev.slice(index + 1)
      ];
    });
  };

  const moveQuestion = (questionId, direction) => {
    markDirty();
    setQuestions((prev) => {
      const index = prev.findIndex((question) => question.localId === questionId);
      const target = index + direction;
      if (index < 0 || target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };

  const toggleQuestion = (questionId) => {
    setCollapsedQuestions((prev) => {
      const next = new Set(prev);
      if (next.has(questionId)) next.delete(questionId);
      else next.add(questionId);
      return next;
    });
  };

  // --------------------------------------------------
  // MCQ option helpers
  // --------------------------------------------------
  const updateOptionText = (
    questionId,
    optionIndex,
    value
  ) => {
    markDirty();
    setPreviewQuestionId(questionId);
    setTouched((prev) => ({ ...prev, [`options-${questionId}`]: true }));
    setQuestions((prev) =>
      prev.map((question) => {
        if (question.localId !== questionId) {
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
    questionId,
    optionIndex
  ) => {
    markDirty();
    setPreviewQuestionId(questionId);
    setTouched((prev) => ({ ...prev, [`options-${questionId}`]: true }));
    setQuestions((prev) =>
      prev.map((question) => {
        if (question.localId !== questionId) {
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

  const updateExplanation = (questionId, value) => {
    markDirty();
    setPreviewQuestionId(questionId);
    setTouched((prev) => ({ ...prev, [`explanation-${questionId}`]: true }));
    setQuestions((prev) =>
      prev.map((question) =>
        question.localId === questionId
          ? { ...question, explanation: value }
          : question
      )
    );
  };

  const addOption = (questionId) => {
    const question = questions.find((item) => item.localId === questionId);
    if (!question || question.options.length >= MAX_MCQ_OPTIONS) return;
    markDirty();
    setPreviewQuestionId(questionId);
    setTouched((prev) => ({ ...prev, [`options-${questionId}`]: true }));
    setQuestions((prev) =>
      prev.map((item) =>
        item.localId === questionId
          ? { ...item, options: [...item.options, { text: "", is_correct: false }] }
          : item
      )
    );
  };

  const removeOption = (questionId, optionIndex) => {
    const question = questions.find((item) => item.localId === questionId);
    if (!question || question.options.length <= MIN_MCQ_OPTIONS) return;
    markDirty();
    setPreviewQuestionId(questionId);
    setTouched((prev) => ({ ...prev, [`options-${questionId}`]: true }));
    setQuestions((prev) =>
      prev.map((item) =>
        item.localId === questionId
          ? { ...item, options: item.options.filter((_, index) => index !== optionIndex) }
          : item
      )
    );
  };

  // --------------------------------------------------
  // Validation
  // --------------------------------------------------

  const validationErrors = {};
  const numericTimeLimit = Number(timeLimitMinutes);
  const numericAttempts = Number(maxAttempts);
  const numericPassingPercent = Number(passingPercent);

  if (!title.trim()) {
    validationErrors.title = "Title is required.";
  } else if (title.trim().length > 250) {
    validationErrors.title = "Title must be 250 characters or fewer.";
  }
  if (
    !Number.isInteger(numericTimeLimit) ||
    numericTimeLimit < 1 ||
    numericTimeLimit > 180
  ) {
    validationErrors.timeLimit = "Enter a whole number from 1 to 180 minutes.";
  }
  if (
    !Number.isInteger(numericAttempts) ||
    numericAttempts < 1 ||
    numericAttempts > 10
  ) {
    validationErrors.attempts = "Enter a whole number from 1 to 10 attempts.";
  }
  if (
    passingPercent === "" ||
    !Number.isFinite(numericPassingPercent) ||
    numericPassingPercent < 0 ||
    numericPassingPercent > 100
  ) {
    validationErrors.passingPercent = "Enter a percentage from 0 to 100.";
  }
  if (
    dueDateEnabled &&
    (!dueAt || !Number.isFinite(new Date(dueAt).getTime()) ||
      dueAt < minDueAt)
  ) {
    validationErrors.dueAt = "Choose a valid date and time in the future.";
  }
  if (!Array.isArray(questions) || questions.length === 0) {
    validationErrors.questions = "Add at least one question.";
  } else if (questions.length > MAX_QUIZ_QUESTIONS) {
    validationErrors.questions = `A quiz can contain no more than ${MAX_QUIZ_QUESTIONS} questions.`;
  } else {
    questions.forEach((question, questionIndex) => {
      const prompt = question.prompt.trim();
      if (prompt.length < 10 || prompt.length > 5000) {
        validationErrors[`prompt-${question.localId}`] =
          `Question ${questionIndex + 1} prompt must contain between 10 and 5,000 characters.`;
      }

      if (assessmentType === "quiz") {
        const options = Array.isArray(question.options) ? question.options : [];
        const optionErrors = [];

        if (options.length < MIN_MCQ_OPTIONS) {
          optionErrors.push(`Question ${questionIndex + 1} needs at least two answer options.`);
        } else if (options.length > MAX_MCQ_OPTIONS) {
          optionErrors.push(`Question ${questionIndex + 1} can have no more than six answer options.`);
        }
        if (options.some((option) => !option.text.trim())) {
          optionErrors.push(`Question ${questionIndex + 1} has a blank option; fill in every answer choice.`);
        }
        const normalizedOptions = options
          .map((option) => option.text.trim().toLocaleLowerCase())
          .filter(Boolean);
        if (new Set(normalizedOptions).size !== normalizedOptions.length) {
          optionErrors.push(`Question ${questionIndex + 1} has duplicate answer options.`);
        }
        if (options.filter((option) => option.is_correct).length !== 1) {
          optionErrors.push(`Question ${questionIndex + 1} must have exactly one correct answer.`);
        }
        if (optionErrors.length) {
          validationErrors[`options-${question.localId}`] = optionErrors;
        }

        if ((question.explanation || "").length > 2000) {
          validationErrors[`explanation-${question.localId}`] =
            `Question ${questionIndex + 1} explanation must be 2,000 characters or fewer.`;
        }
      }
    });
  }

  const showError = (field) => submitAttempted || touched[field];
  const canSubmit = Object.keys(validationErrors).length === 0;
  const requestedQuestionCount = Number(questionCountInput);
  const canApplyQuestionCount =
    Number.isInteger(requestedQuestionCount) &&
    requestedQuestionCount >= 1 &&
    requestedQuestionCount <= MAX_QUIZ_QUESTIONS &&
    requestedQuestionCount !== questions.length;
  const previewQuestion =
    questions.find((question) => question.localId === previewQuestionId) ||
    questions[0];
  const previewQuestionIndex = questions.findIndex(
    (question) => question.localId === previewQuestion?.localId
  );

  // --------------------------------------------------
  // Submit
  // --------------------------------------------------

 

const submitAssessment = async () => {
    console.log("4. submitAssessment started");
  setSaving(true);
  setError("");

  try {
    const isQuiz = assessmentType === "quiz";

    const payload = {
      title: title.trim(),
      course_id: Number(courseId),
      lesson_id: Number(lessonId),
      purpose: isQuiz ? "lesson_quiz" : "assignment",
      is_final: isFinal,
      response_mode: isQuiz ? "quiz" : "file",
      time_limit_seconds: Number(timeLimitMinutes) * 60,
      max_attempts: Number(maxAttempts),
      passing_percent: Number(passingPercent),
      due_at: dueAt.trim() !== ""
        ? new Date(dueAt).toISOString()
        : null,
      questions: questions.map((question) => {
        if (isQuiz) {
          return {
            prompt: question.prompt.trim(),
            skill_id: question.skill_id ?? null,
            explanation: question.explanation.trim(),
            options: question.options.map((option) => ({
              text: option.text.trim(),
              is_correct: option.is_correct,
            })),
          };
        }

        return {
          prompt: question.prompt.trim(),
          skill_id: question.skill_id ?? null,
        };
      }),
    };

    await createAssessment(payload);

    // Only clear the draft after successful creation
    window.localStorage.removeItem(draftKey);

    setIsDirty(false);

    // Navigate only after successful creation
    navigate(`/course-manager/${courseId}`);

  } catch (err) {
    console.error("Assessment creation error:", err);

    setError(
      err.message || "Failed to create assessment. Please try again."
    );
  } finally {
    setSaving(false);
  }
};


const handleSubmit = async (event) => {
  event.preventDefault();
    console.log("1. handleSubmit triggered");
  setError("");
  setSubmitAttempted(true);

    if (!canSubmit) {
    console.log("2. Validation failed:", validationErrors);
    return;
  }

  if (isFinal) {
    console.log("3. Showing final confirmation");
    setShowFinalConfirm(true);
    return;
  }
  // Require confirmation for final assessments.
  if (isFinal) {
    setShowFinalConfirm(true);
    return;
  }

  await submitAssessment();
};


  return (
    <div className="assessment-builder">
      <header className="assessment-builder-header">
        <div className="assessment-builder-heading">
          <button
            className="assessment-back-button"
            type="button"
            onClick={navigateAway}
          >
            <span aria-hidden="true">←</span> Back to syllabus
          </button>
          <p className="assessment-builder-eyebrow">
            {assessmentType === "writing" ? "Writing assessment" : "Lesson quiz"}
          </p>
          <h1>{assessmentType === "writing" ? "Create writing assessment" : "Create quiz"}</h1>
        </div>
        {!isDirty && draftSavedAt && (
          <span className="assessment-draft-saved-at" aria-live="polite">
            Draft saved at {new Date(draftSavedAt).toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit"
            })}
          </span>
        )}
      </header>

      {error && (
        <div className="error-message" role="alert">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit}>
        <div className="assessment-editor-grid">
          <div className="assessment-editor-main">

        {/* ==========================================
            ASSESSMENT TYPE
        ========================================== */}

        <section className="assessment-form-card assessment-type-card" aria-labelledby="assessment-type-heading">
          <h2 id="assessment-type-heading">1. Assessment type</h2>

          <label className={assessmentType === "quiz" ? "assessment-type-option is-selected" : "assessment-type-option"}>
            <input
              type="radio"
              name="assessmentType"
              value="quiz"
              checked={assessmentType === "quiz"}
              onChange={() =>
                handleTypeChange("quiz")
              }
            />
            <span>
              <strong>MCQ / Lesson Quiz</strong>
              <small>2–6 answer choices with one correct answer</small>
            </span>
          </label>

          <label className={assessmentType === "writing" ? "assessment-type-option is-selected" : "assessment-type-option"}>
            <input
              type="radio"
              name="assessmentType"
              value="writing"
              checked={assessmentType === "writing"}
              onChange={() =>
                handleTypeChange("writing")
              }
            />
            <span>
              <strong>Writing Assignment</strong>
            </span>
          </label>
        </section>

        {/* ==========================================
            BASIC INFORMATION
        ========================================== */}

        <section className="assessment-form-card assessment-settings-card" aria-labelledby="assessment-settings-heading">
          <h2 id="assessment-settings-heading">
            {assessmentType === "quiz"
              ? "2. Quiz information"
              : "2. Writing assessment information"}
          </h2>
          <p className="assessment-required-legend">
            <span className="required-indicator" aria-hidden="true">*</span>
            {" "}Required
          </p>

          <div className="assessment-field">
            <label htmlFor="assessment-title">
              Title {validationErrors.title && <span className="required-indicator" aria-hidden="true">*</span>}
            </label>

            <input
              id="assessment-title"
              type="text"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                markDirty();
              }}
              onBlur={() => setTouched((prev) => ({ ...prev, title: true }))}
              maxLength={250}
              required
              aria-invalid={Boolean(showError("title") && validationErrors.title)}
              aria-describedby="assessment-title-help assessment-title-count"
              placeholder={
                assessmentType === "quiz"
                  ? "e.g. Lesson 1 Quiz"
                  : "e.g. IELTS Writing Task 2"
              }
            />
            <span className="assessment-field-help" id="assessment-title-help">
              Give learners a clear name for this assessment.
            </span>
            <span className="assessment-field-meta" id="assessment-title-count">
              {title.length}/250
            </span>
            {showError("title") && validationErrors.title && (
              <span className="assessment-field-error" role="alert">{validationErrors.title}</span>
            )}
          </div>

          <div className="assessment-field">
            <label htmlFor="assessment-time-limit">
              Time limit {validationErrors.timeLimit && <span className="required-indicator" aria-hidden="true">*</span>}
            </label>

            <input
              id="assessment-time-limit"
              type="number"
              min="1"
              max="180"
              step="1"
              value={timeLimitMinutes}
              onChange={(e) => {
                setTimeLimitMinutes(e.target.value);
                markDirty();
              }}
              onBlur={() => setTouched((prev) => ({ ...prev, timeLimit: true }))}
              required
              aria-invalid={Boolean(showError("timeLimit") && validationErrors.timeLimit)}
              aria-describedby="assessment-time-limit-help"
            />
            <span className="assessment-field-help" id="assessment-time-limit-help">
              1–180 minutes.
            </span>
            {showError("timeLimit") && validationErrors.timeLimit && (
              <span className="assessment-field-error" role="alert">{validationErrors.timeLimit}</span>
            )}
          </div>

          <div className="assessment-field">
            <label htmlFor="assessment-max-attempts">
              Maximum attempts {validationErrors.attempts && <span className="required-indicator" aria-hidden="true">*</span>}
            </label>

            <input
              id="assessment-max-attempts"
              type="number"
              min="1"
              max="10"
              step="1"
              value={maxAttempts}
              onChange={(e) => {
                setMaxAttempts(e.target.value);
                markDirty();
              }}
              onBlur={() => setTouched((prev) => ({ ...prev, attempts: true }))}
              required
              aria-invalid={Boolean(showError("attempts") && validationErrors.attempts)}
              aria-describedby="assessment-attempts-help"
            />
            <span className="assessment-field-help" id="assessment-attempts-help">
              Choose how many submissions each learner can make (1–10).
            </span>
            {showError("attempts") && validationErrors.attempts && (
              <span className="assessment-field-error" role="alert">{validationErrors.attempts}</span>
            )}
          </div>

          <div className="assessment-field">
            <label htmlFor="assessment-passing-percent">
              Passing score {validationErrors.passingPercent && <span className="required-indicator" aria-hidden="true">*</span>}
            </label>

            <div className="assessment-percent-input">
              <input
                id="assessment-passing-percent"
                type="number"
                min="0"
                max="100"
                step="1"
                value={passingPercent}
                onChange={(e) => {
                  setPassingPercent(e.target.value);
                  markDirty();
                }}
                onBlur={() => setTouched((prev) => ({ ...prev, passingPercent: true }))}
                required
                aria-invalid={Boolean(showError("passingPercent") && validationErrors.passingPercent)}
                aria-describedby="assessment-passing-help"
              />
              <span aria-hidden="true">%</span>
            </div>
            <span className="assessment-field-help" id="assessment-passing-help">
              Minimum score learners need to pass (0–100%).
            </span>
            {showError("passingPercent") && validationErrors.passingPercent && (
              <span className="assessment-field-error" role="alert">{validationErrors.passingPercent}</span>
            )}
          </div>

          <div className="assessment-field assessment-due-date-field">
            <label className="assessment-field-label" htmlFor="assessment-due-date">
              Due date
            </label>
            <label className="assessment-checkbox-row">
              <input
                type="checkbox"
                checked={dueDateEnabled}
                onChange={(e) => {
                  setDueDateEnabled(e.target.checked);
                  if (!e.target.checked) setDueAt("");
                  if (e.target.checked) {
                    setTouched((prev) => ({ ...prev, dueAt: true }));
                  }
                  markDirty();
                }}
              />
              Set a due date
            </label>
            <input
              id="assessment-due-date"
              type="datetime-local"
              min={minDueAt}
              value={dueAt}
              disabled={!dueDateEnabled}
              onChange={(e) => {
                setDueAt(e.target.value);
                markDirty();
              }}
              onBlur={() => setTouched((prev) => ({ ...prev, dueAt: true }))}
              aria-invalid={Boolean(showError("dueAt") && validationErrors.dueAt)}
              aria-describedby="assessment-due-date-help"
            />
            <span className="assessment-field-help" id="assessment-due-date-help">
              No due date is set unless you enable one. Deadlines must be in the future.
            </span>
            {showError("dueAt") && validationErrors.dueAt && (
              <span className="assessment-field-error" role="alert">{validationErrors.dueAt}</span>
            )}
          </div>

          <div className="assessment-final-row">
            <label className="assessment-checkbox-row">
              <input
                type="checkbox"
                checked={isFinal}
                onChange={(e) => {
                  setIsFinal(e.target.checked);
                  markDirty();
                }}
              />
              <span>
                <strong>This is the final assessment</strong>
              </span>
            </label>
          </div>
        </section>

        {/* ==========================================
            QUESTIONS
        ========================================== */}

        <section className="assessment-form-card assessment-question-section" aria-labelledby="assessment-questions-heading">
          <h2 id="assessment-questions-heading">
            {assessmentType === "quiz"
              ? "3. Questions"
              : "3. Writing prompt"}
          </h2>
          {assessmentType === "writing" && (
            <p className="assessment-section-description">
              Write a clear task prompt. It will appear exactly as entered in the
              learner preview.
            </p>
          )}

          {assessmentType === "quiz" && (
            <div className="assessment-question-overview">
              <nav className="assessment-question-jump-list" aria-label="Jump to question">
                {questions.map((question, index) => (
                  <a
                    key={question.localId}
                    className={previewQuestionId === question.localId ? "is-active" : ""}
                    href={`#assessment-question-${question.localId}`}
                    aria-current={previewQuestionId === question.localId ? "true" : undefined}
                    onClick={() => {
                      setPreviewQuestionId(question.localId);
                      if (collapsedQuestions.has(question.localId)) {
                        toggleQuestion(question.localId);
                      }
                    }}
                  >
                    Q{index + 1}
                  </a>
                ))}
              </nav>
              <div className="assessment-question-count-controls">
                <label className="assessment-question-count-label" htmlFor="assessment-question-count">
                  Total questions
                </label>
                <input
                  id="assessment-question-count"
                  type="number"
                  min="1"
                  max={MAX_QUIZ_QUESTIONS}
                  step="1"
                  value={questionCountInput}
                  onChange={(event) => setQuestionCountInput(event.target.value)}
                  aria-describedby="assessment-question-count-help"
                />
                <span className="assessment-question-count-help" id="assessment-question-count-help">
                  1–{MAX_QUIZ_QUESTIONS}
                </span>
                <button
                  className="assessment-set-question-count"
                  type="button"
                  onClick={applyQuestionCount}
                  disabled={!canApplyQuestionCount}
                >
                  Set total
                </button>
              </div>
            </div>
          )}

          {questions.map((question, questionIndex) => {
            const questionPromptId = `assessment-prompt-${question.localId}`;
            const promptErrorKey = `prompt-${question.localId}`;
            const optionsErrorKey = `options-${question.localId}`;
            const explanationErrorKey = `explanation-${question.localId}`;
            const isCollapsed = collapsedQuestions.has(question.localId);

            return (
                <article
                  key={question.localId}
                  className="question-card"
                  id={`assessment-question-${question.localId}`}
                >
                  {assessmentType === "quiz" ? (
                    <div className="assessment-question-card-header">
                      <div className="assessment-question-card-title">
                        <h3>Question {questionIndex + 1}</h3>
                      </div>
                      <div className="assessment-question-controls" role="group" aria-label={`Question ${questionIndex + 1} actions`}>
                        <button
                          className="assessment-question-action-button"
                          type="button"
                          onClick={() => moveQuestion(question.localId, -1)}
                          disabled={questionIndex === 0}
                          title="Move up"
                          aria-label={`Move question ${questionIndex + 1} up`}
                        >
                          <ArrowUpIcon />
                        </button>
                        <button
                          className="assessment-question-action-button"
                          type="button"
                          onClick={() => moveQuestion(question.localId, 1)}
                          disabled={questionIndex === questions.length - 1}
                          title="Move down"
                          aria-label={`Move question ${questionIndex + 1} down`}
                        >
                          <ArrowDownIcon />
                        </button>
                        <button
                          className="assessment-question-action-button"
                          type="button"
                          onClick={() => duplicateQuestion(question.localId)}
                          disabled={questions.length >= MAX_QUIZ_QUESTIONS}
                          title="Duplicate"
                          aria-label={`Duplicate question ${questionIndex + 1}`}
                        >
                          <CopyIcon />
                        </button>
                        <button
                          className="assessment-question-action-button"
                          type="button"
                          onClick={() => toggleQuestion(question.localId)}
                          aria-expanded={!isCollapsed}
                          title={isCollapsed ? "Expand" : "Collapse"}
                          aria-label={`${isCollapsed ? "Expand" : "Collapse"} question ${questionIndex + 1}`}
                        >
                          <ChevronIcon up={!isCollapsed} />
                        </button>
                        <button
                          className="assessment-question-action-button is-destructive"
                          type="button"
                          onClick={() => removeQuestion(question.localId)}
                          disabled={questions.length <= 1}
                          title="Delete"
                          aria-label={`Delete question ${questionIndex + 1}`}
                        >
                          <TrashIcon />
                        </button>
                      </div>
                    </div>
                  ) : null}

                  {!isCollapsed && (
                    <div
                      className="assessment-question-content"
                      id={`assessment-question-content-${question.localId}`}
                    >
                      <div className="assessment-question-prompt-field">
                        <label htmlFor={questionPromptId}>
                          {assessmentType === "quiz" ? "Question text" : "Writing prompt"}
                          {validationErrors[promptErrorKey] && (
                            <span className="required-indicator" aria-hidden="true"> *</span>
                          )}
                        </label>
                        <textarea
                          id={questionPromptId}
                          value={question.prompt}
                          onChange={(e) => updateQuestionPrompt(question.localId, e.target.value)}
                          onBlur={() => setTouched((prev) => ({ ...prev, [promptErrorKey]: true }))}
                          maxLength={5000}
                          minLength={10}
                          required
                          aria-invalid={Boolean(showError(promptErrorKey) && validationErrors[promptErrorKey])}
                          aria-describedby={`assessment-prompt-help-${question.localId} assessment-prompt-count-${question.localId}`}
                          rows={assessmentType === "quiz" ? 3 : 8}
                          placeholder={
                            assessmentType === "quiz"
                              ? "Enter your question..."
                              : "Enter the IELTS writing task / assignment prompt..."
                          }
                        />
                        <div className="assessment-field-meta">
                          <span id={`assessment-prompt-help-${question.localId}`}>
                            At least 10 characters; up to 5,000.
                          </span>
                          <span id={`assessment-prompt-count-${question.localId}`}>
                            {question.prompt.length}/5,000
                          </span>
                        </div>
                        {showError(promptErrorKey) && validationErrors[promptErrorKey] && (
                          <span className="assessment-field-error" role="alert">
                            {validationErrors[promptErrorKey]}
                          </span>
                        )}
                      </div>

                      {assessmentType === "quiz" && (
                        <>
                          <section
                            className="assessment-option-editor"
                            aria-labelledby={`assessment-options-heading-${question.localId}`}
                          >
                            <div className="assessment-option-editor-heading">
                              <div>
                                <h3 id={`assessment-options-heading-${question.localId}`}>Answer options</h3>
                                <p id={`assessment-options-help-${question.localId}`}>
                                  Mark the correct answer. Add 2–6 unique options; all rows need text.
                                </p>
                              </div>
                              <span>{question.options.length}/{MAX_MCQ_OPTIONS}</span>
                            </div>

                            <div className="assessment-option-list" role="radiogroup" aria-label={`Correct answer for question ${questionIndex + 1}`}>
                              {question.options.map((option, optionIndex) => {
                                const letter = String.fromCharCode(65 + optionIndex);
                                const radioId = `correct-${question.localId}-${optionIndex}`;
                                const textId = `option-${question.localId}-${optionIndex}`;

                                return (
                                  <div
                                    className={`assessment-option-row${option.is_correct ? " is-correct" : ""}`}
                                    key={`${question.localId}-option-${optionIndex}`}
                                  >
                                    <span className="assessment-option-letter" aria-hidden="true">{letter}</span>
                                    <label className="assessment-option-text-label" htmlFor={textId}>
                                      <span className="sr-only">Option {letter} text</span>
                                      <span className="assessment-option-input-wrap">
                                        <input
                                          id={textId}
                                          type="text"
                                          value={option.text}
                                          onChange={(e) => updateOptionText(question.localId, optionIndex, e.target.value)}
                                          maxLength={1000}
                                          required
                                          aria-invalid={Boolean(showError(optionsErrorKey) && !option.text.trim())}
                                          aria-describedby={`assessment-options-help-${question.localId}${showError(optionsErrorKey) && validationErrors[optionsErrorKey] ? ` assessment-option-errors-${question.localId}` : ""}`}
                                          placeholder={`Enter option ${letter}`}
                                        />
                                        {!option.text.trim() && (
                                          <span className="required-indicator" aria-hidden="true">*</span>
                                        )}
                                      </span>
                                    </label>
                                    <label className="assessment-correct-answer-control" htmlFor={radioId}>
                                      <input
                                        id={radioId}
                                        type="radio"
                                        name={`correct-${question.localId}`}
                                        checked={option.is_correct}
                                        onChange={() => selectCorrectOption(question.localId, optionIndex)}
                                        aria-label={`Mark option ${letter} as the correct answer`}
                                      />
                                      <strong>{option.is_correct ? "Correct answer" : "Mark correct"}</strong>
                                    </label>
                                    <button
                                      className="assessment-remove-option"
                                      type="button"
                                      onClick={() => removeOption(question.localId, optionIndex)}
                                      disabled={question.options.length <= MIN_MCQ_OPTIONS}
                                      aria-label={`Remove option ${letter} from question ${questionIndex + 1}`}
                                      title={question.options.length <= MIN_MCQ_OPTIONS ? "At least two options are required" : `Remove option ${letter}`}
                                    >
                                      Remove
                                    </button>
                                  </div>
                                );
                              })}
                            </div>
                            {showError(optionsErrorKey) && validationErrors[optionsErrorKey] && (
                              <ul
                                className="assessment-field-error assessment-option-errors"
                                id={`assessment-option-errors-${question.localId}`}
                                role="alert"
                              >
                                {validationErrors[optionsErrorKey].map((message) => (
                                  <li key={message}>{message}</li>
                                ))}
                              </ul>
                            )}
                            <button
                              className="assessment-add-option"
                              type="button"
                              onClick={() => addOption(question.localId)}
                              disabled={question.options.length >= MAX_MCQ_OPTIONS}
                            >
                              Add option
                            </button>
                          </section>

                          <div className="assessment-question-explanation">
                            <label htmlFor={`assessment-explanation-${question.localId}`}>
                              Explanation <span className="assessment-optional-label">(optional)</span>
                            </label>
                            <textarea
                              id={`assessment-explanation-${question.localId}`}
                              value={question.explanation || ""}
                              onChange={(e) => updateExplanation(question.localId, e.target.value)}
                              onBlur={() => setTouched((prev) => ({ ...prev, [explanationErrorKey]: true }))}
                              maxLength={2000}
                              rows={2}
                              aria-invalid={Boolean(showError(explanationErrorKey) && validationErrors[explanationErrorKey])}
                              aria-describedby={`assessment-explanation-help-${question.localId}`}
                              placeholder="Explain why the correct answer is right (shown after submission)."
                            />

                            {showError(explanationErrorKey) && validationErrors[explanationErrorKey] && (
                              <span className="assessment-field-error" role="alert">
                                {validationErrors[explanationErrorKey]}
                              </span>
                            )}
                          </div>
                        </>
                      )}
                    </div>
                  )}
                </article>
            );
          })}

        </section>

          </div>
          <aside className="assessment-preview-panel" aria-label="Student preview">
              <div className="assessment-preview-heading">
                <h2>Student preview</h2>
              </div>
              <article className="assessment-student-card">
                <div className="assessment-student-task-heading">
                  <div>
                    <h3>{title.trim() || (assessmentType === "quiz" ? "Untitled quiz" : "Untitled writing assessment")}</h3>
                    <p>
                      {Number(timeLimitMinutes) > 0
                        ? `${timeLimitMinutes} ${Number(timeLimitMinutes) === 1 ? "minute" : "minutes"}`
                        : "Time limit not set"} · {assessmentType === "quiz" ? "Lesson quiz" : "Writing"}
                    </p>
                  </div>
                </div>
                {dueDateEnabled && dueAt && Number.isFinite(new Date(dueAt).getTime()) && (
                  <p className="assessment-preview-detail">
                    Due {new Date(dueAt).toLocaleString()}
                  </p>
                )}
                {isFinal && (
                  <p className="assessment-preview-final">Final assessment</p>
                )}
                {assessmentType === "writing" ? (
                  <>
                    <div className="assessment-student-prompt">
                      <h4>Task prompt</h4>
                      <p className={questions[0]?.prompt.trim() ? "" : "assessment-preview-placeholder"}>
                        {questions[0]?.prompt.trim() ||
                          "Your prompt will appear here as you create it."}
                      </p>
                    </div>
                    <label className="assessment-student-response">
                      Student response 
                      <textarea disabled maxLength={5000} placeholder="A learner will write their response here." rows={6} />
                      <span className="assessment-field-meta">0/5,000 characters</span>
                    </label>
                  </>
                ) : (
                  <div className="assessment-preview-quiz-questions">
                    {previewQuestion && (
                      <section className="assessment-preview-quiz-question">
                        <h4>Question {previewQuestionIndex + 1}</h4>
                        <p className={previewQuestion.prompt.trim() ? "" : "assessment-preview-placeholder"}>
                          {previewQuestion.prompt.trim() || "Your question will appear here."}
                        </p>
                        <ol type="A">
                          {previewQuestion.options.map((option, optionIndex) => (
                            <li
                              className={!option.text.trim() ? "assessment-preview-option-placeholder" : ""}
                              key={`${previewQuestion.localId}-preview-${optionIndex}`}
                            >
                              {option.text.trim() || `Option ${String.fromCharCode(65 + optionIndex)}`}
                            </li>
                          ))}
                        </ol>
                      </section>
                    )}
                  </div>
                )}
              </article>
            </aside>
        </div>

        <div className="assessment-actions">
          <button
            className="assessment-cancel-button"
            onClick={navigateAway}
            type="button"
          >
            Cancel
          </button>
          <button
            className="assessment-save-draft-button"
            onClick={handleSaveDraft}
            type="button"
          >
            Save draft
          </button>
          <button
            className="assessment-submit-button"
            type="submit"
            disabled={saving || !canSubmit}
            aria-describedby={!canSubmit ? "assessment-submit-help" : undefined}
          >
            {saving
              ? "Creating..."
              : assessmentType === "quiz"
                ? "Create quiz"
                : "Create writing assessment"}
          </button>
          {!canSubmit && (
            <span className="assessment-submit-help" id="assessment-submit-help">
              Complete required fields to create this assessment.
            </span>
          )}
        </div>

      </form>
       {showFinalConfirm && (
        <div className="final-confirm-overlay">
          <div
            className="final-confirm-modal"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="final-confirm-title"
            aria-describedby="final-confirm-description"
          >
            <h2 id="final-confirm-title">
              Confirm Final Assessment
            </h2>

            <p id="final-confirm-description">
              Are you sure you want to create this as a final assessment?
              Once created, you cannot change this setting afterward.
            </p>

            <div className="final-confirm-actions">
              <button
                type="button"
                className="final-confirm-cancel"
                onClick={() => setShowFinalConfirm(false)}
                disabled={saving}
              >
                Cancel
              </button>

              <button
                type="button"
                className="final-confirm-submit"
                onClick={() => {
                  setShowFinalConfirm(false);
                  submitAssessment();
                }}
                disabled={saving}
              >
                {saving ? "Creating..." : "Confirm"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}