import { useParams, Link } from "react-router-dom";
// import { featuredCourse, courses } from "../../data/courses";
import { useEffect, useState } from "react";
import SvgIcon from "../../components/Common/SvgIcon";
import "./Course.css";
import CourseReviews from "./CourseReviews";
import CourseSyllabus from "./CourseSyllabus";
import CourseMaterials from "./CourseMaterials";
import EnrollButton from "../../components/CoursePage/EnrollButton";
import { useEnrollStatus } from "../../components/CoursePage/EnrollButton/useEnrollStatus";
import BackNavigation from "../../components/Common/BackNavigation";

export default function Course() {
  const { courseId } = useParams();

  const [course, setCourse] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [activeTab, setActiveTab] = useState("syllabus");

  // Completion
  const [completionLoading, setCompletionLoading] = useState(false);
  const [completionError, setCompletionError] = useState("");
  const [completionResult, setCompletionResult] = useState(null);

  // report
  const [showReportModal, setShowReportModal] = useState(false);
const [reportReason, setReportReason] = useState("");
const [reportLoading, setReportLoading] = useState(false);
const [reportError, setReportError] = useState("");
const [reportSuccess, setReportSuccess] = useState("");

  //enrollment
  const enrollment = useEnrollStatus({ courseId: course?.id });

  useEffect(() => {
    async function fetchCourse() {
      if (!courseId) {
        setError("Course ID is missing.");
        setLoading(false);
        return;
      }

      try {
        setLoading(true);
        setError("");

        const response = await fetch(
          `http://localhost:3000/courses/details/${courseId}`,
        );

        if (!response.ok) {
          throw new Error(
            response.status === 404
              ? "Course not found."
              : "Failed to load course.",
          );
        }

        const data = await response.json();
        setCourse(data.course ?? data);
      } catch (err) {
        setError(err.message || "Something went wrong.");
      } finally {
        setLoading(false);
      }
    }

    fetchCourse();
  }, [courseId]);

  // prevent course recommendation appearing throughout pages
  useEffect(() => {
    setCompletionResult(null);
    setCompletionError("");
    setCompletionLoading(false);
  }, [courseId]);
  
  //report
  async function handleSubmitReport() {
  if (!reportReason.trim()) {
    setReportError("Please enter a reason.");
    return;
  }

  try {
    setReportLoading(true);
    setReportError("");
    setReportSuccess("");

    const response = await fetch(
      `http://localhost:3000/courses/${course.id}/report`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "include",
        body: JSON.stringify({
          reason: reportReason.trim(),
        }),
      },
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || "Failed to submit report.");
    }

    setReportSuccess("Report submitted successfully.");
    setReportReason("");
  } catch (err) {
    setReportError(
      err.message || "Failed to submit report.",
    );
  } finally {
    setReportLoading(false);
  }
}


  // Completion
 async function handleCompleteCourse() {
  const requestedCourseId = course.id;

  try {
    setCompletionLoading(true);
    setCompletionError("");
    setCompletionResult(null);

    const response = await fetch(
      "http://localhost:3000/courses/completion",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "include",
        body: JSON.stringify({
          courseId: requestedCourseId,
          score: 85,
        }),
      },
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || "Failed to complete course.");
    }

    setCompletionResult((current) =>
      requestedCourseId === course.id ? data : current
    );
  } catch (err) {
    setCompletionError(err.message || "Failed to complete course.");
  } finally {
    setCompletionLoading(false);
  }
}

  if (loading) {
    return (
      <div className="course-page">
        <p>Loading course...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="course-page">
        <BackNavigation to="/">Back to courses</BackNavigation>
        <p role="alert">{error}</p>
      </div>
    );
  }

  if (!course) {
    return (
      <div className="course-page">
        <BackNavigation to="/">Back to courses</BackNavigation>
        <p className="course-page__not-found">Course not found.</p>
      </div>
    );
  }

  const thumbnail = course.thumbnail_url || course.thumbnail || "";

  const instructorName =
    typeof course.instructor === "string"
      ? course.instructor
      : course.instructor?.name || "Not specified";

  const instructorThumbnail =
    course.instructorThumbnail || course.instructor?.thumbnail || "icons.svg";

  const tags = course.tags ?? [];


  return (
    <div className="course-page">
      <BackNavigation to="/">Back to courses</BackNavigation>

      <article className="course-detail">
        <img
          className="course-detail__image"
          src={thumbnail}
          alt={course.title || "Course"}
        />

        <div className="course-detail__content">
          <h1>{course.title || "Untitled course"}</h1>

          <div className="course-detail__meta-badges">
            {course.enrollmentCount && (
              <span className="course-detail__tag">
                Enrolled by {course.enrollmentCount}+
              </span>
            )}

            {tags.slice(0, 2).map((tag, idx) => (
              <span key={idx} className="course-detail__tag">
                {tag}
              </span>
            ))}

            {(course.rate || course.rating) && (
              <span className="course-detail__tag course-detail__tag--rating">
                <SvgIcon
                  name="star"
                  size={14}
                  color="#ff9500"
                  style={{ marginRight: 4 }}
                />
                {course.rate || course.rating} ({course.reviews?.length ?? 0})
              </span>
            )}
          </div>

          <div className="course-detail__instructor">
            <img
              src={`/${instructorThumbnail.replace(/^\//, "")}`}
              alt=""
              onError={(event) => {
                event.currentTarget.style.display = "none";
              }}
            />
            <span>{instructorName}</span>
          </div>

          <p className="course-detail__description">
            {course.description || "No description available yet."}
          </p>

          <div className="course-detail__meta-info">
            {course.duration && (
              <span className="course-detail__duration">
                Duration: {course.duration}
              </span>
            )}

            {course.level && (
              <span className="course-detail__level">
                Level: {course.level}
              </span>
            )}
          </div>

          <div className="enroll-button-container">
            <EnrollButton courseId={course.id} enrollment={enrollment} />
            {enrollment.status === "enrolled" && (
  <button
    type="button"
    className="course-report-button"
    onClick={() => {
      setShowReportModal(true);
      setReportError("");
      setReportSuccess("");
    }}
  >
    Report Course
  </button>
)}
          </div>
          {enrollment.status === "enrolled" && (
            <div className="course-completion">
              <button
                type="button"
                onClick={handleCompleteCourse}
                disabled={completionLoading}
              >
                {completionLoading ? "Processing..." : "Complete Course (Demo)"}
              </button>

              {completionError && <p role="alert">{completionError}</p>}

              {completionResult && (
                <section aria-live="polite">
                  <h2>Personalized Recommendations</h2>
                  <p>{completionResult.message}</p>

                  {completionResult.recommendations.length === 0 ? (
                    <p>No recommendations available.</p>
                  ) : (
                    completionResult.recommendations.map((item, index) => (
                      <article
                        key={`${item.recommendation_type}-${item.course_id}-${index}`}
                        className="course-recommendation"
                      >
                        <h3>{item.recommendation_type}</h3>
                        <p>{item.course_title}</p>
                        <p>
                          Skill: {item.skill_code} | Band: {item.initial_band}
                        </p>
                        <Link to={`/courses/${item.course_id}`}>
                          View course
                        </Link>
                      </article>
                    ))
                  )}
                </section>
              )}
            </div>
          )}
        </div>
      </article>

      {course.prerequisites && (
        <article className="course-detail__prerequisite-section">
          <h2 className="course-detail__prerequisite">Prerequisite:</h2>
          <p>{course.prerequisites}</p>
        </article>
      )}

      <nav className="course-tabs-nav" aria-label="Course section navigation">
        <button
          onClick={() => setActiveTab("syllabus")}
          className={activeTab === "syllabus" ? "active" : ""}
        >
          Syllabus
        </button>

        <button
          onClick={() => setActiveTab("materials")}
          className={activeTab === "materials" ? "active" : ""}
        >
          Materials/Links
        </button>

        <button
          onClick={() => setActiveTab("reviews")}
          className={activeTab === "reviews" ? "active" : ""}
        >
          Reviews
        </button>
      </nav>

      {activeTab === "syllabus" &&
        (enrollment.status === "enrolled" ? (
          <CourseSyllabus courseId={course.id} />
        ) : enrollment.status === "checking" ? (
          <p>Checking enrollment...</p>
        ) : enrollment.status === "unauthenticated" ? (
          <p>Please log in to access the syllabus.</p>
        ) : enrollment.status === "error" ? (
          <p role="alert">{enrollment.error}</p>
        ) : (
          <p>Enroll in this course to access the syllabus.</p>
        ))}

      {activeTab === "materials" && (
        <CourseMaterials materials={course.materials ?? []} />
      )}

      {activeTab === "reviews" && (
  <CourseReviews
    courseId={course.id}
    enrollmentStatus={enrollment.enrollmentStatus}
  />
)}
      {showReportModal && (
  <div className="report-modal-overlay">
    <div className="report-modal">

      <h2>Report Course</h2>

      <p>
        Please tell us why you want to report this course.
      </p>

      <textarea
        value={reportReason}
        onChange={(e) => {
          setReportReason(e.target.value);
          setReportError("");
        }}
        placeholder="Enter your reason..."
        rows={5}
        disabled={reportLoading}
      />

      {reportError && (
        <p className="report-error" role="alert">
          {reportError}
        </p>
      )}

      {reportSuccess && (
        <p className="report-success">
          {reportSuccess}
        </p>
      )}

      <div className="report-modal-actions">

        <button
          type="button"
          onClick={() => {
            setShowReportModal(false);
            setReportReason("");
            setReportError("");
            setReportSuccess("");
          }}
          disabled={reportLoading}
        >
          Cancel
        </button>

        <button
          type="button"
          onClick={handleSubmitReport}
          disabled={reportLoading}
        >
          {reportLoading ? "Sending..." : "Send"}
        </button>

      </div>

    </div>
  </div>
)}
    </div>
  );
}
