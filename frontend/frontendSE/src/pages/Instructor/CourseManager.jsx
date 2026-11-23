import React, { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import "./CourseManager.css";
import CourseManagerSyllabus from "./CourseManagerSyllabus";
import CourseManagerMaterial from "./CourseManagerMaterial";
import ielts_1 from "../../assets/ielts_1.jpg";

const BASE_URL = "http://localhost:3000";

export default function CourseManager() {
  const navigate = useNavigate();
  const { courseId } = useParams();

  const [course, setCourse] = useState(null);
  const [chapters, setChapters] = useState([]);
  const [lessons, setLessons] = useState({});

  const [loadingCourse, setLoadingCourse] = useState(true);
  const [loadingChapters, setLoadingChapters] = useState(true);

  const [error, setError] = useState("");

  const [activeTab, setActiveTab] = useState("syllabus");

  // Add chapters things
  const [chapterTitle, setChapterTitle] = useState("");
  const [chapterPosition, setChapterPosition] = useState("");

  const [editingChapter, setEditingChapter] = useState(null);
  const [editingChapterTitle, setEditingChapterTitle] = useState("");
  const [editingChapterPosition, setEditingChapterPosition] = useState("");

  /*
   * --------------------------------------------------
   * GET COURSE
   * --------------------------------------------------
   */
  useEffect(() => {
    const fetchCourse = async () => {
      try {
        setLoadingCourse(true);

        const response = await fetch(`${BASE_URL}/courses/get/${courseId}`, {
          credentials: "include",
        });

        if (!response.ok) {
          throw new Error("Failed to fetch course");
        }

        const data = await response.json();
        setCourse(data);
      } catch (error) {
        console.error(error);
        setError("Failed to load course.");
      } finally {
        setLoadingCourse(false);
      }
    };

    if (courseId) {
      fetchCourse();
    }
  }, [courseId]);

  /*
   * --------------------------------------------------
   * GET CHAPTERS
   * GET LESSONS FOR EACH CHAPTER
   * --------------------------------------------------
   */
  const fetchChaptersAndLessons = async () => {
    try {
      setLoadingChapters(true);

      const response = await fetch(`${BASE_URL}/courses/${courseId}/chapters`, {
        credentials: "include",
      });

      if (!response.ok) {
        throw new Error("Failed to fetch chapters");
      }

      const data = await response.json();

      console.log("Chapter API response:", data);

      const chapterData = data.data;

      setChapters(chapterData);

      const lessonResults = await Promise.all(
        chapterData.map(async (chapter) => {
          const lessonResponse = await fetch(
            `${BASE_URL}/courses/chapter/${chapter.id}/lessons`,
            {
              credentials: "include",
            },
          );

          console.log(
            `Lesson response for chapter ${chapter.id}:`,
            lessonResponse.status,
          );

          if (!lessonResponse.ok) {
            throw new Error(
              `Failed to fetch lessons for chapter ${chapter.id}`,
            );
          }

          const lessonResponseData = await lessonResponse.json();

          // If lesson API returns { message, data }
          const lessonData = lessonResponseData.data;

          return {
            chapterId: chapter.id,
            lessons: lessonData,
          };
        }),
      );

      const lessonMap = {};

      lessonResults.forEach((item) => {
        lessonMap[item.chapterId] = item.lessons;
      });

      setLessons(lessonMap);
    } catch (error) {
      console.error(error);
      setError("Failed to load course chapters.");
    } finally {
      setLoadingChapters(false);
    }
  };

  useEffect(() => {
    if (courseId) {
      fetchChaptersAndLessons();
    }
  }, [courseId]);

  // Add chapter, handle add chapter

 const handleAddChapter = async () => {
  if (!chapterTitle.trim() || !chapterPosition) {
    alert("Please enter chapter title and position.");
    return;
  }

  try {
    const response = await fetch(`${BASE_URL}/courses/chapter/post`, {
      method: "POST",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        course_id: Number(courseId),
        title: chapterTitle.trim(),
        position: Number(chapterPosition),
      }),
    });

    const data = await response.json();

    console.log("Create chapter response:", data);

    if (!response.ok) {
      throw new Error(data.message || "Failed to create chapter");
    }

    // Clear inputs
    setChapterTitle("");
    setChapterPosition("");

    // Reload chapters and lessons
    await fetchChaptersAndLessons();

    alert("Chapter created successfully!");
  } catch (error) {
    console.error("Create chapter error:", error);
    alert(error.message);
  }
};
  /*
   * --------------------------------------------------
   * HELPER
   * --------------------------------------------------
   */

  const getCourseThumbnail = () => {
    if (course?.thumbnail_url) {
      return course.thumbnail_url;
    }

    return ielts_1;
  };

  /*
   * --------------------------------------------------
   * LOADING
   * --------------------------------------------------
   */

  if (loadingCourse) {
    return (
      <div className="course-detail-container">
        <main className="course-detail-content">
          <p>Loading course...</p>
        </main>
      </div>
    );
  }

  /*
   * --------------------------------------------------
   * ERROR
   * --------------------------------------------------
   */

  if (error) {
    return (
      <div className="course-detail-container">
        <main className="course-detail-content">
          <p>{error}</p>

          <button
            className="edit-course-btn"
            onClick={() => navigate("/instructor-studio")}
          >
            Back to My Courses
          </button>
        </main>
      </div>
    );
  }

  /*
   * --------------------------------------------------
   * MAIN UI
   * --------------------------------------------------
   */

  return (
    <div className="course-detail-container">
      {/* ================= HEADER ================= */}

      <header className="course-header">
        <div className="header-left">
          <span
            className="logo-text"
            onClick={() => navigate("/instructor-studio")}
            title="Back to Instructor Studio"
          >
            ieltstrainer
          </span>
        </div>

        <div className="header-search">
          <svg
            className="search-icon"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <circle cx="11" cy="11" r="8"></circle>

            <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
          </svg>

          <input type="text" placeholder="Search" />
        </div>

        <div className="header-right">
          <button
            className="icon-btn bell-btn"
            onClick={() => navigate("/notifications")}
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path>
              <path d="M13.73 21a2 2 0 0 1-3.46 0"></path>
            </svg>
          </button>

          <div
            className="avatar-circle"
            onClick={() => navigate("/my-account")}
          ></div>
        </div>
      </header>

      {/* ================= MAIN CONTENT ================= */}

      <main className="course-detail-content">
        {/* BACK BUTTON */}

        <button
          className="back-to-courses-btn"
          onClick={() => navigate("/instructor-studio")}
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <line x1="19" y1="12" x2="5" y2="12"></line>

            <polyline points="12 19 5 12 12 5"></polyline>
          </svg>
          Back to My Courses
        </button>

        {/* ================= COURSE INFORMATION ================= */}

        <div className="course-main-info">
          <div className="course-thumb-large">
            <img src={getCourseThumbnail()} alt={course?.title || "Course"} />
          </div>

          <div className="course-summary">
            <h1 className="course-title-text">{course?.title}</h1>

            <div className="instructor-info">
              <div className="author-avatar-placeholder"></div>

              <span className="author-name">Instructor</span>
            </div>

            <p className="course-description">{course?.description}</p>

            <div className="course-meta-row">
              <div className="meta-left">
                {course?.status && (
                  <span className="duration-text">
                    <strong>Status:</strong> {course.status}
                  </span>
                )}

                <div className="badges-group">
                  {course?.category_name && (
                    <span className="badge badge-category">
                      {course.category_name}
                    </span>
                  )}

                  {course?.status && (
                    <span className="badge badge-enrolled">
                      {course.status}
                    </span>
                  )}
                </div>
              </div>

              <button
                className="edit-course-btn"
                onClick={() => navigate(`/course/${courseId}/edit`)}
              >
                Edit Course
              </button>
            </div>
          </div>
        </div>

        {/* ================= PREREQUISITES ================= */}

        {course?.prerequisite_text && (
          <section className="prerequisites-section">
            <h3>Prerequisites</h3>

            <ul>
              {course.prerequisite_text.split("\n").map((item, index) => (
                <li key={index}>{item.replace(/^•\s*/, "")}</li>
              ))}
            </ul>
          </section>
        )}

        {/* ================= TABS ================= */}

        <div className="course-tabs-nav">
          <button
            className={`tab-btn ${activeTab === "syllabus" ? "active" : ""}`}
            onClick={() => setActiveTab("syllabus")}
          >
            Syllabus
          </button>

          <button
            className={`tab-btn ${activeTab === "materials" ? "active" : ""}`}
            onClick={() => setActiveTab("materials")}
          >
            Materials / Links
          </button>
        </div>

        {/* ================= SYLLABUS ================= */}

        {activeTab === "syllabus" && (
          <CourseManagerSyllabus
            chapters={chapters}
            lessons={lessons}
            loading={loadingChapters}
            courseId={courseId}
            navigate={navigate}
            chapterTitle={chapterTitle}
            setChapterTitle={setChapterTitle}
            chapterPosition={chapterPosition}
            setChapterPosition={setChapterPosition}
            handleAddChapter={handleAddChapter}
          />
        )}

        {/* ================= MATERIALS ================= */}

        {activeTab === "materials" && <CourseManagerMaterial />}
      </main>
    </div>
  );
}
