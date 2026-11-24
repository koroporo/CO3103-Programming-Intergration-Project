import React, { useState } from "react";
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
  fetchChaptersAndLessons,
}) {
  // ================= LESSON MODAL =================

  const [showLessonModal, setShowLessonModal] = useState(false);
  const [selectedChapterId, setSelectedChapterId] = useState(null);

  const [lessonTitle, setLessonTitle] = useState("");
  //const [lessonDescription, setLessonDescription] = useState("");
  const [lessonText, setLessonText] = useState("");
  const [videoFile, setVideoFile] = useState(null);
  const [materialFile, setMaterialFile] = useState(null);

  // ================= PUBLISH STATE =================

  const [publishingCourse, setPublishingCourse] = useState(false);
  const [publishingLessonId, setPublishingLessonId] = useState(null);

  // ================= LESSON MODAL =================

  const openLessonModal = (chapterId) => {
    setSelectedChapterId(chapterId);

    // Reset form
    setLessonTitle("");
    //setLessonDescription("");
    setLessonText("");
    setVideoFile(null);
    setMaterialFile(null);

    setShowLessonModal(true);
  };

  const closeLessonModal = () => {
    setShowLessonModal(false);
    setSelectedChapterId(null);
  };

  // ================= CREATE LESSON =================
const handleCreateLesson = async () => {
  console.log("=== CREATE LESSON DEBUG ===");

  console.log("selectedChapterId:", selectedChapterId);
  console.log("lessonTitle:", lessonTitle);
  console.log("lessonText:", lessonText);
  console.log("videoFile:", videoFile);
  console.log("materialFile:", materialFile);

  try {
    // ==========================================
    // 1. CREATE LESSON
    // ==========================================

    const response = await fetch(
      "http://localhost:3000/courses/lesson/post",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "include",
        body: JSON.stringify({
          chapter_id: selectedChapterId,
          title: lessonTitle,
          lesson_content: lessonText,
        }),
      },
    );

    const result = await response.json();

    if (!response.ok) {
      throw new Error(
        result.message || "Failed to create lesson",
      );
    }

    const lessonId = result.data.id;

    console.log("Created lesson:", result.data);
    console.log("Created lesson ID:", lessonId);


    // ==========================================
    // 2. ADD VIDEO ONLY IF SELECTED
    // ==========================================

    if (videoFile) {
      console.log("Adding video...");

      // For now, use the file name as a placeholder URL.
      // Later this will be replaced by real file storage.
      const videoResponse = await fetch(
        `http://localhost:3000/courses/lesson/${lessonId}/video`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          credentials: "include",
          body: JSON.stringify({
            video_url: videoFile.name,
            duration_seconds: 1,
          }),
        },
      );

      const videoResult = await videoResponse.json();

      if (!videoResponse.ok) {
        throw new Error(
          videoResult.message || "Failed to add video",
        );
      }

      console.log("Video created:", videoResult.data);
    }


    // ==========================================
    // 3. ADD MATERIAL ONLY IF SELECTED
    // ==========================================

    if (materialFile) {
      console.log("Adding material...");

      const formData = new FormData();

      formData.append("material", materialFile);
      formData.append("title", materialFile.name);

      const materialResponse = await fetch(
        `http://localhost:3000/courses/lesson/${lessonId}/material`,
        {
          method: "POST",
          credentials: "include",
          body: formData,
        },
      );

      const materialResult =
        await materialResponse.json();

      if (!materialResponse.ok) {
        throw new Error(
          materialResult.message ||
            "Failed to add material",
        );
      }

      console.log(
        "Material created:",
        materialResult.data,
      );
    }


    // ==========================================
    // 4. EVERYTHING SUCCESSFUL
    // ==========================================

    console.log("Lesson creation completed!");

    await fetchChaptersAndLessons();
    closeLessonModal();

  } catch (error) {
    console.error("CREATE LESSON ERROR:", error);
    alert(error.message);
  }
};

  // ================= PUBLISH COURSE =================

  const handlePublishCourse = async () => {
    try {
      setPublishingCourse(true);

      const response = await fetch(
        `http://localhost:3000/courses/${courseId}/publish`,
        {
          method: "PATCH",
          credentials: "include",
        },
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.message || "Failed to publish course"
        );
      }

      alert("Course published successfully!");

    } catch (error) {
      console.error("PUBLISH COURSE ERROR:", error);
      alert(error.message);

    } finally {
      setPublishingCourse(false);
    }
  };

  // ================= PUBLISH LESSON =================

  const handlePublishLesson = async (lessonId) => {
    try {
      setPublishingLessonId(lessonId);

      const response = await fetch(
        `http://localhost:3000/courses/lesson/${lessonId}/publish`,
        {
          method: "PATCH",
          credentials: "include",
        },
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.message || "Failed to publish lesson"
        );
      }

      alert("Lesson published successfully!");

    } catch (error) {
      console.error("PUBLISH LESSON ERROR:", error);
      alert(error.message);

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

      {loading ? (
        <p>Loading chapters...</p>
      ) : (
        <>
          {/* ================= COURSE PUBLISH ================= */}

          <div className="course-publish-section">

            <div>
              <h3>Course Status</h3>

              <span>
                {/* 
                  Your parent component should ideally pass
                  course status as a prop.
                  
                  For now, this button is simply available
                  for the instructor to publish.
                */}
                Ready to publish
              </span>
            </div>

            <button
              className="publish-course-btn"
              onClick={handlePublishCourse}
              disabled={publishingCourse}
            >
              {publishingCourse
                ? "Publishing..."
                : "Publish Course"}
            </button>

          </div>

          {/* ================= ADD CHAPTER ================= */}

          <div className="add-chapter-section">
            <h3>Add Chapter</h3>

            <div className="add-chapter-form">
              <input
                type="text"
                placeholder="Chapter title"
                value={chapterTitle}
                onChange={(e) =>
                  setChapterTitle(e.target.value)
                }
              />

              <input
                type="number"
                placeholder="Position"
                value={chapterPosition}
                onChange={(e) =>
                  setChapterPosition(e.target.value)
                }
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
              <section
                key={chapter.id}
                className="chapter-section"
              >

                {/* ================= CHAPTER HEADER ================= */}

                <div className="chapter-header">
                  <div>
                    <h2>{chapter.title}</h2>

                    <span>
                      Chapter {chapter.position}
                    </span>
                  </div>

                  <button
                    className="edit-course-btn"
                    onClick={() =>
                      console.log(
                        "Edit chapter:",
                        chapter.id
                      )
                    }
                  >
                    Edit Chapter
                  </button>
                </div>

                {/* ================= LESSONS ================= */}

                <div className="syllabus-list">

                  {(lessons[chapter.id] || []).map(
                    (lesson) => (
                      <div
                        key={lesson.id}
                        className="lesson-card"
                      >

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
                            Lesson {lesson.position}:{" "}
                            {lesson.title}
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
                            onClick={() =>
                              navigate(
                                `/course-manager/${courseId}/lesson/${lesson.id}`,
                              )
                            }
                          >
                            Modify
                          </button>

                          {/* PUBLISH LESSON */}

                          {lesson.status === "published" ? (
                            <button
                              className="btn-published"
                              disabled
                            >
                              Published
                            </button>
                          ) : (
                            <button
                              className="btn-publish-lesson"
                              onClick={() =>
                                handlePublishLesson(
                                  lesson.id
                                )
                              }
                              disabled={
                                publishingLessonId ===
                                lesson.id
                              }
                            >
                              {publishingLessonId ===
                              lesson.id
                                ? "Publishing..."
                                : "Publish"}
                            </button>
                          )}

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
                    )
                  )}

                </div>

                {/* ================= ADD LESSON ================= */}

                <div className="add-lesson-wrapper">

                  <button
                    className="add-lesson-btn"
                    onClick={() =>
                      openLessonModal(chapter.id)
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
                      />

                      <line
                        x1="5"
                        y1="12"
                        x2="19"
                        y2="12"
                      />
                    </svg>

                    Add new lesson

                  </button>

                </div>

              </section>
            ))
          )}
        </>
      )}

      {/* ===================================================== */}
      {/* ================= CREATE LESSON MODAL =============== */}
      {/* ===================================================== */}

      {showLessonModal && (
        <div className="lesson-modal-overlay">

          <div className="lesson-modal">

            {/* HEADER */}

            <div className="lesson-modal-header">

              <h2>Create New Lesson</h2>

              <button
                className="modal-close-btn"
                onClick={closeLessonModal}
              >
                ×
              </button>

            </div>

            <div className="lesson-form-content">

              {/* BASIC INFORMATION */}

              <div className="lesson-form-section">

                <label>Lesson title</label>

                <input
                  type="text"
                  placeholder="e.g. IELTS Reading Introduction"
                  value={lessonTitle}
                  onChange={(e) =>
                    setLessonTitle(e.target.value)
                  }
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

                <label>Text content</label>

                <textarea
                  className="lesson-text-editor"
                  placeholder="Type your lesson content here..."
                  value={lessonText}
                  onChange={(e) =>
                    setLessonText(e.target.value)
                  }
                  rows={8}
                />

              </div>

              {/* VIDEO */}

              <div className="lesson-form-section">

                <label>Video</label>

                <div className="upload-box">

                  <input
                    id="video-upload"
                    type="file"
                    accept="video/*"
                    onChange={(e) =>
                      setVideoFile(
                        e.target.files[0]
                      )
                    }
                  />

                  <label htmlFor="video-upload">
                    + Add video
                  </label>

                  {videoFile && (
                    <span className="selected-file">
                      {videoFile.name}
                    </span>
                  )}

                </div>

              </div>

              {/* MATERIAL */}

              <div className="lesson-form-section">

                <label>
                  Handout / Slide / Material
                </label>

                <div className="upload-box">

                  <input
                    id="material-upload"
                    type="file"
                    accept=".pdf,.ppt,.pptx,.doc,.docx,.txt"
                    onChange={(e) =>
                      setMaterialFile(
                        e.target.files[0]
                      )
                    }
                  />

                  <label htmlFor="material-upload">
                    + Add handout / slide
                  </label>

                  {materialFile && (
                    <span className="selected-file">
                      {materialFile.name}
                    </span>
                  )}

                </div>

              </div>

            </div>

            {/* FOOTER */}

            <div className="lesson-modal-footer">

              <button
                className="cancel-lesson-btn"
                onClick={closeLessonModal}
              >
                Cancel
              </button>

              <button
                className="create-lesson-btn"
                onClick={handleCreateLesson}
              >
                Create Lesson
              </button>

            </div>

          </div>

        </div>
      )}

    </div>
  );
}
