import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  getCourse,
  updateCourse,
} from "../../services/instructorCourseManagerService";
import "./CourseEdit.css";

export default function CourseEdit() {
  const navigate = useNavigate();
  const { courseId } = useParams();
  const [loadState, setLoadState] = useState({
    courseId: null,
    course: null,
    error: "",
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();

    getCourse(courseId, { signal: controller.signal })
      .then((loadedCourse) => {
        if (!controller.signal.aborted) {
          setLoadState({
            courseId,
            course: {
              title: loadedCourse.title ?? "",
              description: loadedCourse.description ?? "",
              prerequisite_text: loadedCourse.prerequisite_text ?? "",
              thumbnail_url: loadedCourse.thumbnail_url ?? "",
            },
            error: "",
          });
        }
      })
      .catch((loadError) => {
        if (!controller.signal.aborted) {
          setLoadState({
            courseId,
            course: null,
            error: loadError.message || "Could not load course.",
          });
        }
      });

    return () => controller.abort();
  }, [courseId]);

  const loading = loadState.courseId !== courseId;
  const course = loading ? null : loadState.course;
  const loadError = loading ? "" : loadState.error;

  const handleChange = (event) => {
    const { name, value } = event.target;
    setLoadState((currentState) => ({
      ...currentState,
      course: { ...currentState.course, [name]: value },
    }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError("");

    try {
      await updateCourse(courseId, course);
      navigate(`/course-manager/${courseId}`);
    } catch (saveError) {
      setError(saveError.message || "Could not update course.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="course-edit-page">
      <main className="course-edit-container">
        <button
          className="course-edit-back"
          type="button"
          onClick={() => navigate(`/course-manager/${courseId}`)}
        >
          Back to Course
        </button>
        <h1>Edit Course</h1>
        <p>Update your course details.</p>

        {(error || loadError) && (
          <div className="course-edit-error" role="alert">
            {error || loadError}
          </div>
        )}

        {loading ? (
          <p role="status">Loading course…</p>
        ) : (
          course && (
            <form className="course-edit-form" onSubmit={handleSubmit}>
              <label>
                Course name
                <input
                  name="title"
                  value={course.title}
                  onChange={handleChange}
                  required
                  maxLength={250}
                />
              </label>

              <label>
                Description
                <textarea
                  name="description"
                  value={course.description}
                  onChange={handleChange}
                  required
                  rows={5}
                />
              </label>

              <label>
                Prerequisites
                <textarea
                  name="prerequisite_text"
                  value={course.prerequisite_text}
                  onChange={handleChange}
                  rows={4}
                />
              </label>

              <label>
                Course cover URL
                <input
                  name="thumbnail_url"
                  value={course.thumbnail_url}
                  onChange={handleChange}
                  type="text"
                  placeholder="https://example.com/course-cover.jpg"
                />
              </label>

              <div className="course-edit-actions">
                <button
                  type="button"
                  onClick={() => navigate(`/course-manager/${courseId}`)}
                  disabled={saving}
                >
                  Cancel
                </button>
                <button type="submit" disabled={saving}>
                  {saving ? "Saving…" : "Save changes"}
                </button>
              </div>
            </form>
          )
        )}
      </main>
    </div>
  );
}
