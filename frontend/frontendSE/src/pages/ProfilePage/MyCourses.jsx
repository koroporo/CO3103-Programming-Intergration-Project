
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import "./MyCourses.css";

const API_BASE_URL = "http://localhost:3000";
const DEFAULT_THUMBNAIL = "/course-assets/default-cover.jpg";

// Convert database thumbnail path into a usable image URL
function getThumbnailUrl(thumbnail) {
  if (!thumbnail) {
    return DEFAULT_THUMBNAIL;
  }

  // Frontend public assets
  if (thumbnail.startsWith("/course-assets/")) {
    return thumbnail;
  }

  // Absolute image URL
  if (thumbnail.startsWith("http")) {
    return thumbnail;
  }

  // Backend uploaded files
  return `${API_BASE_URL}/${thumbnail.replace(/^\/+/, "")}`;
}

export default function MyCourses() {
  const navigate = useNavigate();

  const [courses, setCourses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const fetchMyCourses = async () => {
      try {
        setLoading(true);
        setError("");

        const response = await fetch(
          `${API_BASE_URL}/enrollment/get?status=active&limit=20&offset=0`,
          {
            method: "GET",
            credentials: "include",
          },
        );

        const result = await response.json();

        if (!response.ok) {
          throw new Error(
            result.message || "Failed to fetch your courses.",
          );
        }

        setCourses(
          Array.isArray(result.data) ? result.data : [],
        );
      } catch (err) {
        console.error("Fetch my courses error:", err);
        setError(err.message || "Something went wrong.");
      } finally {
        setLoading(false);
      }
    };

    fetchMyCourses();
  }, []);

  // =========================================================
  // Loading
  // =========================================================

  if (loading) {
    return (
      <div className="my-courses-page">
        <h1>My Courses</h1>
        <p>Loading your courses...</p>
      </div>
    );
  }

  // =========================================================
  // Error
  // =========================================================

  if (error) {
    return (
      <div className="my-courses-page">
        <h1>My Courses</h1>
        <p className="my-courses-error">{error}</p>
      </div>
    );
  }

  // =========================================================
  // Main UI
  // =========================================================

  return (
    <div className="my-courses-page">
      <div className="my-courses-header">
        <div>
          <h1>My Courses</h1>
          <p>Continue learning from where you left off.</p>
        </div>

        <span className="my-courses-count">
          {courses.length} courses
        </span>
      </div>

      {courses.length === 0 ? (
        <div className="my-courses-empty">
          <h2>No courses yet</h2>
          <p>
            You have not enrolled in any active courses.
          </p>
        </div>
      ) : (
        <div className="my-courses-grid">
          {courses.map((enrollment) => {
            const course = enrollment.course;

            if (!course) return null;

            return (
              <div
                className="my-course-card"
                key={enrollment.id}
              >
                {/* Course Thumbnail */}
                <div className="my-course-thumbnail">
                  <img
                    src={getThumbnailUrl(course.thumbnail_url)}
                    alt={`${course.title} thumbnail`}
                    onError={(e) => {
                      e.currentTarget.onerror = null;
                      e.currentTarget.src = DEFAULT_THUMBNAIL;
                    }}
                  />
                </div>

                {/* Course Information */}
                <div className="my-course-content">
                  <span className="my-course-status">
                    {enrollment.status}
                  </span>

                  <h2>{course.title}</h2>

                  <p className="my-course-enrolled">
                    Enrolled:{" "}
                    {new Date(
                      enrollment.enrolled_at,
                    ).toLocaleDateString()}
                  </p>

                  <button
                    type="button"
                    className="my-course-button"
                    onClick={() =>
                      navigate(`/courses/${course.id}`)
                    }
                  >
                    Continue Learning
                    <span>→</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
