import React from "react";
import "./CourseManagerSyllabus.css";

export default function CourseManagerSyllabus({
  chapters,
  lessons,
  loading,
  courseId,
  navigate,
  chapterTitle,
  setChapterTitle,
  chapterPosition,
  setChapterPosition,
  handleAddChapter,
}) {
  const getLessonDuration = (lesson) => {
    if (!lesson.duration_seconds) return "";
    return `${Math.ceil(lesson.duration_seconds / 60)} min`;
  };

  return (
    <div className="syllabus-container">
      {loading ? (
        <p>Loading chapters...</p>
      ) : (
        <>
          {/* ================= ADD CHAPTER ================= */}

          <div className="add-chapter-section">
            <h3>Add Chapter</h3>

            <div className="add-chapter-form">
              <input
                type="text"
                placeholder="Chapter title"
                value={chapterTitle}
                onChange={(e) => setChapterTitle(e.target.value)}
              />

              <input
                type="number"
                placeholder="Position"
                value={chapterPosition}
                onChange={(e) => setChapterPosition(e.target.value)}
              />

              <button
                className="add-lesson-btn"
                onClick={handleAddChapter}
              >
                + Add Chapter
              </button>
            </div>
          </div>

          {/* ================= CHAPTERS ================= */}

          {chapters.length === 0 ? (
            <p>No chapters found.</p>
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
                    onClick={() =>
                      console.log("Edit chapter:", chapter.id)
                    }
                  >
                    Edit Chapter
                  </button>
                </div>

                {/* ================= LESSONS ================= */}

                <div className="syllabus-list">
                  {(lessons[chapter.id] || []).map((lesson) => (
                    <div key={lesson.id} className="lesson-card">
                      {/* LESSON THUMB */}

                      <div className="lesson-thumb-card">
                        {getLessonDuration(lesson) && (
                          <span className="duration-badge">
                            {getLessonDuration(lesson)}
                          </span>
                        )}

                        <div className="thumb-graphic">
                          <span className="graphic-title">
                            IELTS
                          </span>

                          <span className="graphic-sub">
                            LESSON
                          </span>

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

                        <p className="lesson-desc">
                          {lesson.description ||
                            "No description available."}
                        </p>

                        <span className="duration-text">
                          Status: {lesson.status}
                        </span>
                      </div>

                      {/* LESSON ACTIONS */}

                      <div className="lesson-actions">
                        <button
                          className="btn-modify"
                          onClick={() =>
                            navigate(
                              `/course-manager/${courseId}/lesson/${lesson.id}`,
                            )
                          }
                        >
                          Modify
                        </button>

                        <button
                          className="btn-delete"
                          onClick={() =>
                            console.log(
                              "Delete lesson:",
                              lesson.id,
                            )
                          }
                        >
                          Delete
                        </button>

                        <button
                          className="btn-drag-handle"
                          title="Reorder lesson"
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
                    onClick={() =>
                      navigate(
                        `/course-manager/${courseId}/chapter/${chapter.id}/lesson/new`,
                      )
                    }
                  >
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.5"
                    >
                      <line
                        x1="12"
                        y1="5"
                        x2="12"
                        y2="19"
                      ></line>

                      <line
                        x1="5"
                        y1="12"
                        x2="19"
                        y2="12"
                      ></line>
                    </svg>

                    Add new lesson
                  </button>
                </div>
              </section>
            ))
          )}
        </>
      )}
    </div>
  );
}