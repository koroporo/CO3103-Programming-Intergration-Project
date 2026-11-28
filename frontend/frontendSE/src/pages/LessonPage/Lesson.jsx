
import { useEffect, useState } from "react";
import { courses, featuredCourse } from "../../data/courses";
import { useNavigate, useParams } from "react-router-dom";
import Comments from "./Comments";
import VideoLayout from "./VideoLayout";
import SlideLayout from "./SlideLayout";
import "./Lesson.css";

// Your backend serves lesson assets from localhost:3000.
function getAssetUrl(url) {
  if (!url) return "";

  const normalizedUrl = url.replace(/\\/g, "/");

  if (
    normalizedUrl.startsWith("http://") ||
    normalizedUrl.startsWith("https://")
  ) {
    return normalizedUrl;
  }

  return `http://localhost:3000${
    normalizedUrl.startsWith("/") ? "" : "/"
  }${normalizedUrl}`;
}

export default function Lesson() {
  const { courseId, lessonId } = useParams();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState("video");

  const [lesson, setLesson] = useState(null);
  const [quiz, setQuiz] = useState(null);

  // Store only attempts belonging to the quiz of this lesson.
  const [attemptHistory, setAttemptHistory] = useState([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function fetchLesson() {
      setLoading(true);
      setError("");
      setLesson(null);
      setQuiz(null);
      setAttemptHistory([]);

      try {
        // ==========================================================
        // 1. Fetch lesson content
        // ==========================================================
        const response = await fetch(
          `http://localhost:3000/courses/${courseId}/lesson/${lessonId}/content`,
          {
            method: "GET",
            credentials: "include",
          },
        );

        const result = await response.json();

        if (!response.ok) {
          throw new Error(
            result.message || "Failed to fetch lesson content.",
          );
        }

        // ==========================================================
        // 2. Fetch assessments
        // ==========================================================
        const assessmentResponse = await fetch(
          "http://localhost:3000/assessments/",
          {
            method: "GET",
            credentials: "include",
          },
        );

        const assessmentResult =
          await assessmentResponse.json();

        if (!assessmentResponse.ok) {
          throw new Error(
            assessmentResult.message ||
              "Failed to fetch assessments.",
          );
        }

        // Find the quiz belonging to THIS course + THIS lesson.
        const lessonQuiz = assessmentResult.data.find(
          (assessment) =>
            String(assessment.course_id) === String(courseId) &&
            String(assessment.lesson_id) === String(lessonId),
        );

        // ==========================================================
        // 3. Fetch ALL attempt history
        // ==========================================================
        let lessonAttemptHistory = [];

        if (lessonQuiz) {
          const historyResponse = await fetch(
            "http://localhost:3000/assessments/attempts/history",
            {
              method: "GET",
              credentials: "include",
            },
          );

          const historyResult =
            await historyResponse.json();

          if (!historyResponse.ok) {
            throw new Error(
              historyResult.message ||
                "Failed to fetch attempt history.",
            );
          }

          // IMPORTANT:
          //
          // The history endpoint returns attempts from
          // multiple assessments.
          //
          // Therefore, do NOT simply use historyResult.data.
          // We only want attempts belonging to this exact quiz.
          lessonAttemptHistory =
            historyResult.data.filter(
              (attempt) =>
                String(attempt.assessment_id) ===
                String(lessonQuiz.id),
            );

          // Optional: show Attempt #1 -> Attempt #2 -> Attempt #3.
          lessonAttemptHistory.sort(
            (a, b) =>
              Number(a.attempt_number) -
              Number(b.attempt_number),
          );
        }

        // ==========================================================
        // 4. Update state
        // ==========================================================
        if (!cancelled) {
          setLesson(result.data);
          setQuiz(lessonQuiz || null);
          setAttemptHistory(lessonAttemptHistory);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err.message || "Something went wrong.",
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    fetchLesson();

    return () => {
      cancelled = true;
    };
  }, [courseId, lessonId]);

  // ==============================================================
  // Find course information from frontend course data
  // ==============================================================
  const course =
    courses.find(
      (c) => String(c.id) === String(courseId),
    ) ||
    (featuredCourse &&
    String(featuredCourse.id) === String(courseId)
      ? featuredCourse
      : null);

  const materials = lesson?.materials || [];

  const slideMaterials = materials.filter(
    (material) =>
      material.material_type === "slides" ||
      material.material_type === "file",
  );

  // ==============================================================
  // Check whether maximum attempts have been reached
  // ==============================================================
  const maxAttemptsReached =
    quiz &&
    quiz.max_attempts !== null &&
    quiz.max_attempts !== undefined &&
    attemptHistory.length >= Number(quiz.max_attempts);

  // ==============================================================
  // Loading state
  // ==============================================================
  if (loading) {
    return (
      <div className="lesson-page-container">
        <p>Loading lesson...</p>
      </div>
    );
  }

  // ==============================================================
  // Error state
  // ==============================================================
  if (error || !lesson) {
    return (
      <div className="lesson-page-container">
        <a
          className="lesson-page__back"
          href={`/courses/${courseId}`}
        >
          <span aria-hidden="true">←</span>{" "}
          Back to course
        </a>

        <p>{error || "Lesson not found."}</p>
      </div>
    );
  }

  return (
    <div className="lesson-page-container">

      {/* ========================================================
          Back to course
      ======================================================== */}
      <a
        className="lesson-page__back"
        href={`/courses/${courseId}`}
      >
        <span aria-hidden="true">←</span>{" "}
        Back to course
      </a>

      {/* ========================================================
          Lesson header
      ======================================================== */}
      <header className="lesson-page__header">
        <h1 className="lesson-page__title">
          {lesson.title}
        </h1>

        {course && (
          <div className="lesson-page__instructor">
            <span className="lesson-page__avatar">
              {course.instructor?.charAt(0) || "T"}
            </span>

            <span>
              Instructor: {course.instructor}
            </span>
          </div>
        )}
      </header>

      {/* ========================================================
          Lesson tabs
      ======================================================== */}
      <nav
        className="lesson-tabs-nav"
        aria-label="Lesson content tabs"
      >
        <button
          onClick={() => setActiveTab("video")}
          className={
            activeTab === "video" ? "active" : ""
          }
        >
          Video
        </button>

        <button
          onClick={() => setActiveTab("slide")}
          className={
            activeTab === "slide" ? "active" : ""
          }
        >
          Slide
        </button>

        <button
          onClick={() => setActiveTab("exercise")}
          className={
            activeTab === "exercise" ? "active" : ""
          }
        >
          Exercises
        </button>
      </nav>

      {/* ========================================================
          Lesson content
      ======================================================== */}
      <div className="lesson-content-area">

        {/* ======================================================
            VIDEO TAB
        ====================================================== */}
        {activeTab === "video" && (
          <>
            {lesson.video ? (
              <VideoLayout
                videoThumbnail={getAssetUrl(
                  course?.thumbnail ||
                    course?.image,
                )}
                videourl={getAssetUrl(
                  lesson.video.video_url,
                )}
              />
            ) : (
              <p>
                No video is available for this lesson.
              </p>
            )}
          </>
        )}

        {/* ======================================================
            SLIDE TAB
        ====================================================== */}
        {activeTab === "slide" && (
          <div className="lesson-materials">

            {slideMaterials.length > 0 ? (
              slideMaterials.map((material) => (
                <div
                  key={material.id}
                  className="lesson-material"
                >
                  <h3>{material.title}</h3>

                  {material.resource_url && (
                    <SlideLayout
                      slide={getAssetUrl(
                        material.resource_url,
                      )}
                    />
                  )}
                </div>
              ))
            ) : (
              <p>
                No materials are available for this
                lesson.
              </p>
            )}

          </div>
        )}

        {/* ======================================================
            EXERCISE TAB
        ====================================================== */}
        {activeTab === "exercise" && (
          <>
            {quiz ? (
              <div className="lesson-quiz-card">

                {/* ==================================================
                    Quiz information
                ================================================== */}
                <h3>{quiz.title}</h3>

                <div className="lesson-quiz-info">
                  <p>
                    Questions:{" "}
                    {quiz.question_count}
                  </p>

                  <p>
                    Time limit:{" "}
                    {quiz.time_limit_seconds
                      ? `${Math.floor(
                          quiz.time_limit_seconds /
                            60,
                        )} minutes`
                      : "No limit"}
                  </p>

                  <p>
                    Maximum attempts:{" "}
                    {quiz.max_attempts ??
                      "Unlimited"}
                  </p>

                  <p>
                    Passing score:{" "}
                    {quiz.passing_percent}%
                  </p>
                </div>

                {/* ==================================================
                    Take quiz / maximum attempts
                ================================================== */}
                {maxAttemptsReached ? (
                  <div className="lesson-quiz-max-attempts">
                    <p>
                      You have reached the maximum
                      number of attempts for this quiz.
                    </p>
                  </div>
                ) : (
                  <button
                    type="button"
                    className="lesson-quiz-button"
                    onClick={() =>
                      navigate(
                        `/courses/${courseId}/lesson/${lessonId}/quiz/${quiz.id}`,
                      )
                    }
                  >
                    Take Quiz
                  </button>
                )}

                {/* ==================================================
                    Attempt history
                ================================================== */}
                {attemptHistory.length > 0 && (
                  <div className="lesson-quiz-history">

                    <h4>Attempt History</h4>

                    {attemptHistory.map(
                      (attempt) => (
                        <div
                          key={attempt.id}
                          className="lesson-quiz-history-item"
                        >

                          <span>
                            Attempt #
                            {attempt.attempt_number}
                          </span>

                          <span>
                            {attempt.status ===
                            "graded"
                              ? `${Number(
                                  attempt.score,
                                ).toFixed(
                                  2,
                                )} / ${Number(
                                  attempt.max_points,
                                ).toFixed(
                                  2,
                                )}`
                              : attempt.status}
                          </span>

                        </div>
                      ),
                    )}

                  </div>
                )}

              </div>
            ) : (
              <p>
                No exercise is available for this
                lesson.
              </p>
            )}
          </>
        )}

        {/* ========================================================
            Lesson text content
        ======================================================== */}
        {lesson.lesson_content && (
          <section className="lesson-content-section">

            <h2>Lesson Content</h2>

            <div className="lesson-content-text">
              {lesson.lesson_content}
            </div>

          </section>
        )}

      </div>

      {/* ==========================================================
          Comments
      ========================================================== */}
      <section
        className="lesson-comments-section"
        aria-label="Lesson comments"
      >
        <h2>Comments</h2>

        <Comments comments={[]} />
      </section>

    </div>
  );
}
