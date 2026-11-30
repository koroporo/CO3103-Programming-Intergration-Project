import { useEffect, useState } from "react";
import { courses, featuredCourse } from "../../data/courses";
import { useNavigate, useParams } from "react-router-dom";
import Comments from "./Comments";
import VideoLayout from "./VideoLayout";
import SlideLayout from "./SlideLayout";
import {
  getCourseApiUrl,
  getCourseAssetUrl,
  getLessonContent,
} from "../../services/instructorCourseManagerService";
import "./Lesson.css";

export default function Lesson() {
  const { courseId, lessonId } = useParams();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState("video");

  const [lesson, setLesson] = useState(null);
  const [instructorView, setInstructorView] = useState(false);

  // ==============================================================
  // Store ALL assessments belonging to this lesson
  // ==============================================================
  const [assessments, setAssessments] = useState([]);

  // ==============================================================
  // Store attempts grouped by assessment ID
  //
  // Example:
  // {
  //   "8": [attempt1, attempt2],
  //   "7": [attempt1],
  //   "3": [attempt1, attempt2]
  // }
  // ==============================================================
  const [attemptHistory, setAttemptHistory] = useState({});

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function fetchLesson() {
      setLoading(true);
      setError("");
      setLesson(null);
      setAssessments([]);
      setAttemptHistory({});
      setInstructorView(false);

      try {
        // ==========================================================
        // 1. Fetch lesson content
        // ==========================================================
        const lessonContent = await getLessonContent(courseId, lessonId);

        // ==========================================================
        // 2. Fetch assessments
        // ==========================================================
        const assessmentResponse = await fetch(
          getCourseApiUrl("/assessments/"),
          {
            method: "GET",
            credentials: "include",
          }
        );

        const assessmentResult =
          await assessmentResponse.json();

        if (!assessmentResponse.ok) {
          throw new Error(
            assessmentResult.message ||
              "Failed to fetch assessments."
          );
        }

        // ==========================================================
        // Find ALL assessments belonging to THIS course + lesson
        // ==========================================================
        const lessonAssessments =
          assessmentResult.data.filter(
            (assessment) =>
              String(assessment.course_id) ===
                String(courseId) &&
              String(assessment.lesson_id) ===
                String(lessonId)
          );

        // ==========================================================
        // 3. Fetch ALL attempt history
        // ==========================================================
        const isInstructorView =
          assessmentResult.view_mode === "instructor";
        const groupedAttemptHistory = {};

        if (lessonAssessments.length > 0 && !isInstructorView) {
          const historyResponse = await fetch(
            getCourseApiUrl("/assessments/attempts/history"),
            {
              method: "GET",
              credentials: "include",
            }
          );

          const historyResult =
            await historyResponse.json();

          if (!historyResponse.ok) {
            throw new Error(
              historyResult.message ||
                "Failed to fetch attempt history."
            );
          }

          // --------------------------------------------------------
          // Create an empty array for every assessment
          // --------------------------------------------------------
          for (const assessment of lessonAssessments) {
            groupedAttemptHistory[
              String(assessment.id)
            ] = [];
          }

          // --------------------------------------------------------
          // Put each attempt into its corresponding assessment
          // --------------------------------------------------------
          for (const attempt of historyResult.data) {
            const assessmentId = String(
              attempt.assessment_id
            );

            if (
              groupedAttemptHistory[assessmentId]
            ) {
              groupedAttemptHistory[
                assessmentId
              ].push(attempt);
            }
          }

          // --------------------------------------------------------
          // Sort attempts:
          // Attempt #1 -> Attempt #2 -> Attempt #3
          // --------------------------------------------------------
          for (
            const assessmentId of Object.keys(
              groupedAttemptHistory
            )
          ) {
            groupedAttemptHistory[
              assessmentId
            ].sort(
              (a, b) =>
                Number(a.attempt_number) -
                Number(b.attempt_number)
            );
          }
        }

        // ==========================================================
        // 4. Update state
        // ==========================================================
        if (!cancelled) {
          setLesson(lessonContent);
          setAssessments(lessonAssessments);
          setAttemptHistory(groupedAttemptHistory);
          setInstructorView(isInstructorView);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err.message ||
              "Something went wrong."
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
      (c) =>
        String(c.id) ===
        String(courseId)
    ) ||
    (featuredCourse &&
    String(featuredCourse.id) ===
      String(courseId)
      ? featuredCourse
      : null);

  const materials =
    lesson?.materials || [];

  const slideMaterials =
    materials.filter(
      (material) =>
        material.material_type ===
          "slides" ||
        material.material_type ===
          "file"
    );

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
          <span aria-hidden="true">
            ←
          </span>{" "}
          Back to course
        </a>

        <p>
          {error ||
            "Lesson not found."}
        </p>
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
        <span aria-hidden="true">
          ←
        </span>{" "}
        Back to course
      </a>

      {/* ========================================================
          Lesson header
      ======================================================== */}
      <header className="lesson-page__header">
        <h1 className="lesson-page__title">
          {lesson.title}
        </h1>

        {(course || lesson.course_title) && (
          <div className="lesson-page__instructor">
            <span className="lesson-page__avatar">
              {course?.instructor?.charAt(0) || "T"}
            </span>

            <span>
              {course?.instructor
                ? `Instructor: ${course.instructor}`
                : `Course: ${lesson.course_title || course?.title}`}
            </span>
          </div>
        )}
      </header>

      {lesson.status && lesson.status !== "published" && (
        <p className="lesson-draft-preview-notice" role="status">
          Draft preview
        </p>
      )}

      {/* ========================================================
          Lesson tabs
      ======================================================== */}
      <nav
        className="lesson-tabs-nav"
        aria-label="Lesson content tabs"
      >
        <button
          onClick={() =>
            setActiveTab("video")
          }
          className={
            activeTab === "video"
              ? "active"
              : ""
          }
        >
          Video
        </button>

        <button
          onClick={() =>
            setActiveTab("slide")
          }
          className={
            activeTab === "slide"
              ? "active"
              : ""
          }
        >
          Slide
        </button>

        <button
          onClick={() =>
            setActiveTab("exercise")
          }
          className={
            activeTab === "exercise"
              ? "active"
              : ""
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
                videoThumbnail={getCourseAssetUrl(
                  course?.thumbnail ||
                    course?.image
                )}
                videourl={getCourseAssetUrl(
                  lesson.video.video_url,
                )}
              />
            ) : (
              <p>
                No video is available
                for this lesson.
              </p>
            )}
          </>
        )}

        {/* ======================================================
            SLIDE TAB
        ====================================================== */}
        {activeTab === "slide" && (
          <div className="lesson-materials">

            {slideMaterials.length >
            0 ? (
              slideMaterials.map(
                (material) => (
                  <div
                    key={material.id}
                    className="lesson-material"
                  >
                    <h3>
                      {material.title}
                    </h3>

                    {material.resource_url && (
                      <SlideLayout
                        slide={getCourseAssetUrl(
                          material.resource_url,
                        )}
                        title={material.title}
                      />
                    )}
                  </div>
                )
              )
            ) : (
              <p>
                No materials are
                available for this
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
            {assessments.length >
            0 ? (
              <div className="lesson-assessments">

                {assessments.map(
                  (assessment) => {

                    // ------------------------------------------------
                    // Get attempts belonging ONLY to this assessment
                    // ------------------------------------------------
                    const attempts =
                      attemptHistory[
                        String(
                          assessment.id
                        )
                      ] || [];

                    // ------------------------------------------------
                    // Find an unfinished attempt.
                    //
                    // IMPORTANT:
                    // This attempt does NOT consume
                    // a maximum attempt.
                    // ------------------------------------------------
                    const inProgressAttempt =
                      attempts.find(
                        (attempt) =>
                          attempt.status ===
                          "in_progress"
                      );

                    // ------------------------------------------------
                    // Only completed attempts count
                    // toward max_attempts.
                    //
                    // Example:
                    //
                    // #1 awaiting_grading
                    // #2 awaiting_grading
                    // #3 in_progress
                    //
                    // usedAttempts = 2
                    // ------------------------------------------------
                    const completedAttempts =
                      attempts.filter(
                        (attempt) =>
                          attempt.status !==
                          "in_progress"
                      );

                    const usedAttempts =
                      completedAttempts.length;

                    // ------------------------------------------------
                    // Maximum attempts is reached ONLY when:
                    //
                    // 1. max_attempts exists
                    // 2. completed attempts >= max
                    // 3. there is NO in-progress attempt
                    //
                    // The third condition is important because
                    // the learner must be able to resume.
                    // ------------------------------------------------
                    const maxAttemptsReached =
                      assessment.max_attempts !==
                        null &&
                      assessment.max_attempts !==
                        undefined &&
                      usedAttempts >=
                        Number(
                          assessment.max_attempts
                        ) &&
                      !inProgressAttempt;

                    // ------------------------------------------------
                    // Determine assessment type
                    // ------------------------------------------------
                    const isQuiz =
                      assessment.purpose ===
                      "lesson_quiz";

                    const isWriting =
                      assessment.purpose ===
                      "assignment";

                    return (
                      <div
                        key={
                          assessment.id
                        }
                        className="lesson-quiz-card"
                      >

                        {/* ==================================================
                            Assessment information
                        ================================================== */}

                        <h3>
                          {
                            assessment.title
                          }
                        </h3>

                        <div className="lesson-quiz-info">

                          <p>
                            Type:{" "}
                            {isQuiz
                              ? "Quiz"
                              : isWriting
                              ? "Writing Assignment"
                              : assessment.purpose}
                          </p>

                          <p>
                            Questions:{" "}
                            {
                              assessment.question_count
                            }
                          </p>

                          <p>
                            Time limit:{" "}
                            {assessment.time_limit_seconds
                              ? `${Math.floor(
                                  assessment.time_limit_seconds /
                                    60
                                )} minutes`
                              : "No limit"}
                          </p>

                          <p>
                            Maximum attempts:{" "}
                            {assessment.max_attempts ??
                              "Unlimited"}
                          </p>

                          <p>
                            Passing score:{" "}
                            {
                              assessment.passing_percent
                            }
                            %
                          </p>

                          <p>
                            Attempts used:{" "}
                            {instructorView ? "Learner-only" : usedAttempts}

                            {!instructorView &&
                            assessment.max_attempts !==
                              null &&
                            assessment.max_attempts !==
                              undefined
                              ? ` / ${assessment.max_attempts}`
                              : ""}
                          </p>

                        </div>

                        {/* ==================================================
                            ASSESSMENT ACTION
                        ================================================== */}

                        {instructorView ? (
                          <p className="lesson-quiz-preview-notice">
                            Instructor preview. Quiz attempts and learner
                            history are available to learners only.
                          </p>
                        ) : inProgressAttempt ? (

                          /*
                           * =================================================
                           * CASE 1:
                           *
                           * There is already an unfinished attempt.
                           *
                           * Do NOT create another attempt.
                           * Pass the existing attemptId to the taking page.
                           * =================================================
                           */
                          <button
                            type="button"
                            className="lesson-quiz-button"
                            onClick={() => {

                              if (
                                isQuiz
                              ) {
                                navigate(
                                  `/courses/${courseId}/lesson/${lessonId}/quiz/${assessment.id}`,
                                  {
                                    state: {
                                      backTo:
                                        `/courses/${courseId}/${lessonId}`,
                                      attemptId:
                                        inProgressAttempt.id,
                                    },
                                  }
                                );

                                return;
                              }

                              if (
                                isWriting
                              ) {
                                navigate(
                                  `/courses/${courseId}/lesson/${lessonId}/writing/${assessment.id}`,
                                  {
                                    state: {
                                      backTo:
                                        `/courses/${courseId}/${lessonId}`,
                                      attemptId:
                                        inProgressAttempt.id,
                                    },
                                  }
                                );

                                return;
                              }
                            }}
                          >
                            {isQuiz
                              ? "Continue Quiz"
                              : "Continue Writing"}
                          </button>

                        ) : maxAttemptsReached ? (

                          /*
                           * =================================================
                           * CASE 2:
                           *
                           * No unfinished attempt remains and
                           * maximum attempts have been used.
                           * =================================================
                           */
                          <div className="lesson-quiz-max-attempts">
                            <p>
                              You have
                              reached
                              the
                              maximum
                              number
                              of
                              attempts
                              for
                              this
                              assessment.
                            </p>
                          </div>

                        ) : (

                          /*
                           * =================================================
                           * CASE 3:
                           *
                           * Learner can create a NEW attempt.
                           * =================================================
                           */
                          <button
                            type="button"
                            className="lesson-quiz-button"
                            onClick={() => {

                              if (
                                isQuiz
                              ) {
                                navigate(
                                  `/courses/${courseId}/lesson/${lessonId}/quiz/${assessment.id}`,
                                  {
                                    state: {
                                      backTo:
                                        `/courses/${courseId}/${lessonId}`,
                                    },
                                  }
                                );

                                return;
                              }

                              if (
                                isWriting
                              ) {
                                navigate(
                                  `/courses/${courseId}/lesson/${lessonId}/writing/${assessment.id}`,
                                  {
                                    state: {
                                      backTo:
                                        `/courses/${courseId}/${lessonId}`,
                                    },
                                  }
                                );

                                return;
                              }
                            }}
                          >
                            {isQuiz
                              ? "Take Quiz"
                              : "Start Writing"}
                          </button>
                        )}

                        {/* ==================================================
                            Attempt history
                        ================================================== */}

                        {!instructorView && attempts.length >
                          0 && (
                          <div className="lesson-quiz-history">

                            <h4>
                              Attempt History
                            </h4>

                            {attempts.map(
                              (
                                attempt
                              ) => (
                                <div
                                  key={
                                    attempt.id
                                  }
                                  className="lesson-quiz-history-item"
                                >

                                  <span>
                                    Attempt #
                                    {
                                      attempt.attempt_number
                                    }
                                  </span>

                                  <span>
                                    {attempt.status ===
                                    "graded"
                                      ? `${Number(
                                          attempt.score
                                        ).toFixed(
                                          2
                                        )} / ${Number(
                                          attempt.max_points
                                        ).toFixed(
                                          2
                                        )}`
                                      : attempt.status ===
                                        "awaiting_grading"
                                      ? "Awaiting grading"
                                      : attempt.status ===
                                        "in_progress"
                                      ? "In progress"
                                      : attempt.status}
                                  </span>

                                </div>
                              )
                            )}

                          </div>
                        )}

                      </div>
                    );
                  }
                )}

              </div>
            ) : (
              <p>
                No exercise is
                available for this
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

            <h2>
              Lesson Content
            </h2>

            <div className="lesson-content-text">
              {
                lesson.lesson_content
              }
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
        <h2>
          Comments
        </h2>

        <Comments comments={[]} />
      </section>

    </div>
  );
}