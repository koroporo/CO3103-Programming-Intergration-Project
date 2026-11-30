import { useCallback, useEffect, useRef, useState } from "react";
import "./CourseManagerSyllabus.css";
import {
  addLessonMaterial,
  addLessonVideo,
  createLesson,
  getVideoDuration,
  publishLesson,
} from "../../services/instructorCourseManagerService";

export default function CourseManagerSyllabus({
  chapters,
  lessons,
  loading,
  courseId,
  navigate,
  chapterTitle,
  setChapterTitle,
  handleAddChapter,
  fetchChaptersAndLessons,
  creatingChapter,
  chapterFeedback,
  syllabusError,
}) {
  // ================= LESSON MODAL =================

  const [showLessonModal, setShowLessonModal] = useState(false);
  const [selectedChapterId, setSelectedChapterId] = useState(null);

  const [lessonTitle, setLessonTitle] = useState("");
  //const [lessonDescription, setLessonDescription] = useState("");
  const [lessonText, setLessonText] = useState("");
  const [videoFile, setVideoFile] = useState(null);
  const [materialFile, setMaterialFile] = useState(null);
  const [creatingLesson, setCreatingLesson] = useState(false);
  const [modalError, setModalError] = useState("");
  const [actionFeedback, setActionFeedback] = useState(null);
  const [pendingLessonId, setPendingLessonId] = useState(null);
  const [videoUploaded, setVideoUploaded] = useState(false);
  const [materialUploaded, setMaterialUploaded] = useState(false);
  const lessonTitleInputRef = useRef(null);
  const lessonTriggerRef = useRef(null);

  const [publishingLessonId, setPublishingLessonId] = useState(null);

  // ================= LESSON MODAL =================

  const openLessonPreview = (lessonId) => {
    navigate(`/courses/${courseId}/${lessonId}`);
  };

  const openLessonModal = (chapterId, event) => {
    lessonTriggerRef.current = event.currentTarget;
    setSelectedChapterId(chapterId);
    setModalError("");

    // Reset form
    setLessonTitle("");
    //setLessonDescription("");
    setLessonText("");
    setVideoFile(null);
    setMaterialFile(null);
    setPendingLessonId(null);
    setVideoUploaded(false);
    setMaterialUploaded(false);

    setShowLessonModal(true);
  };

  const dismissLessonModal = useCallback(() => {
    setShowLessonModal(false);
    setSelectedChapterId(null);
    lessonTriggerRef.current?.focus();
  }, []);

  const closeLessonModal = useCallback(() => {
    if (pendingLessonId) {
      void fetchChaptersAndLessons();
      setActionFeedback({
        type: "error",
        message:
          "The lesson was created, but an attachment may still need to be added.",
      });
    }

    dismissLessonModal();
  }, [dismissLessonModal, fetchChaptersAndLessons, pendingLessonId]);

  useEffect(() => {
    if (!showLessonModal) return undefined;

    lessonTitleInputRef.current?.focus();
    const handleKeyDown = (event) => {
      if (event.key === "Escape" && !creatingLesson) {
        closeLessonModal();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [showLessonModal, creatingLesson, closeLessonModal]);

  // ================= CREATE LESSON =================
  const handleCreateLesson = async () => {
    if (!lessonTitle.trim()) {
      setModalError("Enter a lesson title to continue.");
      return;
    }

    setCreatingLesson(true);
    setModalError("");
    try {
      let lessonId = pendingLessonId;
      if (!lessonId) {
        const result = await createLesson({
          chapterId: selectedChapterId,
          title: lessonTitle,
          content: lessonText,
        });
        lessonId = result?.data?.id;
        if (!lessonId) {
          throw new Error(
            "The lesson was created, but the server did not return its ID.",
          );
        }
        setPendingLessonId(lessonId);
      }

      if (videoFile && !videoUploaded) {
        const durationSeconds = await getVideoDuration(videoFile);
        await addLessonVideo(lessonId, videoFile, durationSeconds);
        setVideoUploaded(true);
      }

      if (materialFile && !materialUploaded) {
        await addLessonMaterial(lessonId, materialFile);
        setMaterialUploaded(true);
      }

      const refreshed = await fetchChaptersAndLessons();
      setPendingLessonId(null);
      dismissLessonModal();
      setActionFeedback({
        type: refreshed ? "success" : "error",
        message: refreshed
          ? "Lesson created."
          : "Lesson created, but the syllabus could not refresh. Try reloading it.",
      });
    } catch (error) {
      setModalError(error.message || "Could not create lesson.");
    } finally {
      setCreatingLesson(false);
    }
  };

  // ================= PUBLISH LESSON =================

  const handlePublishLesson = async (lessonId) => {
    try {
      setPublishingLessonId(lessonId);

      await publishLesson(lessonId);
      const refreshed = await fetchChaptersAndLessons();
      setActionFeedback({
        type: refreshed ? "success" : "error",
        message: refreshed
          ? "Lesson published successfully."
          : "Lesson published, but the syllabus could not refresh. Try reloading.",
      });
    } catch (error) {
      setActionFeedback({
        type: "error",
        message: error.message || "Could not publish lesson.",
      });
    } finally {
      setPublishingLessonId(null);
    }
  };

  // ================= OTHER =================

  const getLessonDuration = (lesson) => {
    if (!lesson.duration_seconds) return "";
    return `${Math.ceil(lesson.duration_seconds / 60)} min`;
  };

  return (
    <div className="syllabus-container">
      {actionFeedback && (
        <p
          className={`course-feedback course-feedback--${actionFeedback.type}`}
          role={actionFeedback.type === "error" ? "alert" : "status"}
          aria-live="polite"
        >
          {actionFeedback.message}
        </p>
      )}

      {loading ? (
        <p className="course-loading-inline" role="status" aria-live="polite">
          Loading chapters and lessons…
        </p>
      ) : (
        <>
          {/* ================= CHAPTERS ================= */}

          {chapters.length === 0 && !syllabusError ? (
            <p className="course-empty-state">
              No chapters yet. Add your first lesson group to start building
              the course syllabus.
            </p>
          ) : (
            chapters.map((chapter) => (
              <section key={chapter.id} className="chapter-section">
                {/* ================= CHAPTER HEADER ================= */}

                <div className="chapter-header">
                  <div>
                    <h2>{chapter.title}</h2>

                    <span>Chapter {chapter.position}</span>
                  </div>

                  <button
                    className="edit-course-btn"
                    type="button"
                    disabled
                    title="Chapter editing is not available yet."
                  >
                    Edit Chapter
                  </button>
                </div>

                {/* ================= LESSONS ================= */}

                <div className="syllabus-list">
                  {(lessons[chapter.id] || []).map((lesson) => (
                    <div
                      key={lesson.id}
                      className="lesson-card"
                      role="link"
                      tabIndex={0}
                      aria-label={`Preview lesson: ${lesson.title}${lesson.status === "draft" ? " (draft)" : ""}`}
                      onClick={(event) => {
                        if (!event.target.closest("button")) {
                          openLessonPreview(lesson.id);
                        }
                      }}
                      onKeyDown={(event) => {
                        if (
                          event.target === event.currentTarget &&
                          (event.key === "Enter" || event.key === " ")
                        ) {
                          event.preventDefault();
                          openLessonPreview(lesson.id);
                        }
                      }}
                    >
                      {/* LESSON THUMB */}

                      <div className="lesson-thumb-card">
                        {getLessonDuration(lesson) && (
                          <span className="duration-badge">
                            {getLessonDuration(lesson)}
                          </span>
                        )}

                        <div className="thumb-graphic">
                          <span className="graphic-title">IELTS</span>

                          <span className="graphic-sub">LESSON</span>

                          <div className="graphic-lines">
                            <div className="line line-long"></div>

                            <div className="line line-short"></div>
                          </div>
                        </div>
                      </div>

                      {/* LESSON DETAILS */}

                      <div className="lesson-details">
                        <h3 className="lesson-title">
                          Lesson {lesson.position}: {lesson.title}
                        </h3>

                        {/* <p className="lesson-desc">
                            {lesson.description ||
                              "No description available."}
                          </p> */}

                        <span className="duration-text">
                          Status: {lesson.status}
                        </span>
                      </div>

                      {/* LESSON ACTIONS */}

                      <div className="lesson-actions">
                        <button
                          className="btn-modify"
                          type="button"
                          onClick={() =>
                            navigate(
                              `/course-manager/${courseId}/lesson/${lesson.id}/edit`,
                            )
                          }
                        >
                          Modify
                        </button>
                        <button
                          className="btn-create-quiz"
                          type="button"
                          onClick={() =>
                            navigate(
                              `/course-manager/${courseId}/lesson/${lesson.id}/quiz/create`,
                            )
                          }
                        >
                          + Create Quiz
                        </button>

                        {/* PUBLISH LESSON */}

                        {lesson.status === "published" ? (
                          <button
                            className="btn-published"
                            type="button"
                            disabled
                          >
                            Published
                          </button>
                        ) : (
                          <button
                            className="btn-publish-lesson"
                            type="button"
                            onClick={() => handlePublishLesson(lesson.id)}
                            disabled={publishingLessonId === lesson.id}
                          >
                            {publishingLessonId === lesson.id
                              ? "Publishing..."
                              : "Publish"}
                          </button>
                        )}

                        <button
                          className="btn-delete"
                          type="button"
                          disabled
                          title="Lesson deletion is not available yet."
                        >
                          Delete
                        </button>

                        <button
                          className="btn-drag-handle"
                          type="button"
                          title="Reorder lesson"
                          aria-label={`Reorder lesson ${lesson.title}`}
                          disabled
                        >
                          <svg
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                          >
                            <path d="M7 15l5 5 5-5"></path>
                            <path d="M7 9l5-5 5 5"></path>
                          </svg>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                {/* ================= ADD LESSON ================= */}

                <div className="add-lesson-wrapper">
                  <button
                    className="add-lesson-btn"
                    type="button"
                    onClick={(event) => openLessonModal(chapter.id, event)}
                  >
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.5"
                      aria-hidden="true"
                    >
                      <line x1="12" y1="5" x2="12" y2="19" />

                      <line x1="5" y1="12" x2="19" y2="12" />
                    </svg>
                    Add new lesson
                  </button>
                </div>
              </section>
            ))
          )}
        </>
      )}
         {/* ================= ADD CHAPTER ================= */}

          <section
            className="add-chapter-section"
            aria-labelledby="add-chapter-title"
          >
            <h3 id="add-chapter-title">Add Lessons Group</h3>

            <form
              className="add-chapter-form"
              onSubmit={handleAddChapter}
              aria-labelledby="add-chapter-title"
            >
              <input
                type="text"
                aria-label="Chapter title"
                placeholder="Lessons group title"
                required
                value={chapterTitle}
                onChange={(e) => setChapterTitle(e.target.value)}
              />

              <button
                className="add-lesson-btn"
                type="submit"
                disabled={creatingChapter}
              >
                {creatingChapter ? "Adding chapter…" : "+ Add Chapter"}
              </button>
            </form>

            {chapterFeedback && (
              <p
                className={`course-feedback course-feedback--${chapterFeedback.type}`}
                role={chapterFeedback.type === "error" ? "alert" : "status"}
                aria-live="polite"
              >
                {chapterFeedback.message}
              </p>
            )}
          </section>

      {/* ===================================================== */}
      {/* ================= CREATE LESSON MODAL =============== */}
      {/* ===================================================== */}

      {showLessonModal && (
        <div
          className="lesson-modal-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeLessonModal();
          }}
        >
          <div
            className="lesson-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-lesson-title"
          >
            {/* HEADER */}

            <div className="lesson-modal-header">
              <h2 id="create-lesson-title">Create New Lesson</h2>

              <button
                className="modal-close-btn"
                type="button"
                aria-label="Close create lesson dialog"
                onClick={closeLessonModal}
              >
                ×
              </button>
            </div>

            <div className="lesson-form-content">
              {/* BASIC INFORMATION */}

              <div className="lesson-form-section">
                <label htmlFor="lesson-title">Lesson title</label>

                <input
                  ref={lessonTitleInputRef}
                  id="lesson-title"
                  type="text"
                  placeholder="e.g. IELTS Reading Introduction"
                  required
                  value={lessonTitle}
                  onChange={(e) => setLessonTitle(e.target.value)}
                />
              </div>

              {/* <div className="lesson-form-section">

                <label>Description</label>

                <textarea
                  placeholder="Describe what students will learn in this lesson..."
                  value={lessonDescription}
                  onChange={(e) =>
                    setLessonDescription(e.target.value)
                  }
                  rows={4}
                />

              </div> */}

              {/* TEXT CONTENT */}

              <div className="lesson-form-section">
                <label htmlFor="lesson-text">Text content</label>

                <textarea
                  id="lesson-text"
                  className="lesson-text-editor"
                  placeholder="Type your lesson content here..."
                  value={lessonText}
                  onChange={(e) => setLessonText(e.target.value)}
                  rows={8}
                />
              </div>

              {/* VIDEO */}

              <div className="lesson-form-section">
                <label htmlFor="video-upload">Video</label>

                <div className="upload-box">
                  <input
                    id="video-upload"
                    type="file"
                    accept="video/*"
                    aria-label="Choose a lesson video"
                    onChange={(e) => setVideoFile(e.target.files[0])}
                  />

                  <label htmlFor="video-upload">+ Add video</label>

                  {videoFile && (
                    <span className="selected-file">{videoFile.name}</span>
                  )}
                </div>
              </div>

              {/* MATERIAL */}

              <div className="lesson-form-section">
                <label htmlFor="material-upload">Handout / Slide / Material</label>

                <div className="upload-box">
                  <input
                    id="material-upload"
                    type="file"
                    accept=".pdf,.ppt,.pptx,.doc,.docx,.xls,.xlsx,.csv,.txt,.png,.jpg,.jpeg,.gif,.webp,.svg,.bmp,.tif,.tiff,.odt,.ods,.odp,.mp4,.webm,.mp3,.wav,.ogg"
                    aria-label="Choose a lesson handout"
                    onChange={(e) => setMaterialFile(e.target.files[0])}
                  />

                  <label htmlFor="material-upload">+ Add handout / slide</label>

                  {materialFile && (
                    <span className="selected-file">{materialFile.name}</span>
                  )}
                </div>
              </div>
            </div>

            {modalError && (
              <p className="lesson-modal-error" role="alert">
                {modalError}
              </p>
            )}

            {/* FOOTER */}

            <div className="lesson-modal-footer">
              <button
                className="cancel-lesson-btn"
                type="button"
                onClick={closeLessonModal}
                disabled={creatingLesson}
              >
                Cancel
              </button>

              <button
                className="create-lesson-btn"
                type="button"
                onClick={handleCreateLesson}
                disabled={creatingLesson}
              >
                {creatingLesson ? "Creating lesson…" : "Create Lesson"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
