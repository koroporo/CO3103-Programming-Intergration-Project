import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import "./CourseManager.css";
import CourseManagerSyllabus from "./CourseManagerSyllabus";
import CourseManagerMaterial from "./CourseManagerMaterial";
import BackNavigation from "../../components/Common/BackNavigation";
import ielts_1 from "../../assets/ielts_1.jpg";
import {
  createChapter,
  getCourse,
  getCourseSyllabus,
  publishCourse,
} from "../../services/instructorCourseManagerService";

function getErrorMessage(error, fallback) {
  return error instanceof Error ? error.message : fallback;
}

export default function CourseManager() {
  const navigate = useNavigate();
  const { courseId } = useParams();

  const [course, setCourse] = useState(null);
  const [loadedCourseId, setLoadedCourseId] = useState(null);
  const [chapters, setChapters] = useState([]);
  const [lessons, setLessons] = useState({});
  const [loadedSyllabusCourseId, setLoadedSyllabusCourseId] = useState(null);
  const [loadingCourse, setLoadingCourse] = useState(true);
  const [loadingChapters, setLoadingChapters] = useState(true);
  const [courseError, setCourseError] = useState("");
  const [syllabusError, setSyllabusError] = useState("");
  const [courseErrorForId, setCourseErrorForId] = useState(null);
  const [syllabusErrorForId, setSyllabusErrorForId] = useState(null);
  const [activeTab, setActiveTab] = useState("syllabus");

  const [chapterTitle, setChapterTitle] = useState("");
  const [creatingChapter, setCreatingChapter] = useState(false);
  const [chapterFeedback, setChapterFeedback] = useState(null);
  const [publishingCourse, setPublishingCourse] = useState(false);
  const [publishFeedback, setPublishFeedback] = useState(null);

  const fetchCourse = useCallback(
    (signal) => getCourse(courseId, { signal }),
    [courseId],
  );

  const reloadCourse = async () => {
    setLoadingCourse(true);
    setCourseError("");
    try {
      const data = await fetchCourse();
      setCourse(data);
      setLoadedCourseId(courseId);
      setCourseError("");
      setCourseErrorForId(courseId);
      return true;
    } catch (error) {
      setCourseError(getErrorMessage(error, "Could not load course."));
      setCourseErrorForId(courseId);
      return false;
    } finally {
      setLoadingCourse(false);
    }
  };

  useEffect(() => {
    const controller = new AbortController();
    fetchCourse(controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) {
          setCourse(data);
          setLoadedCourseId(courseId);
          setCourseError("");
          setCourseErrorForId(courseId);
        }
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          setCourseError(getErrorMessage(error, "Could not load course."));
          setCourseErrorForId(courseId);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoadingCourse(false);
        }
      });

    return () => controller.abort();
  }, [courseId, fetchCourse]);

  const fetchChaptersAndLessons = useCallback(
    (signal) => getCourseSyllabus(courseId, { signal }),
    [courseId],
  );

  const reloadSyllabus = async ({ silent = false } = {}) => {
    if (!silent) setLoadingChapters(true);
    setSyllabusError("");
    try {
      const result = await fetchChaptersAndLessons();
      setChapters(result.chapters);
      setLessons(result.lessons);
      setLoadedSyllabusCourseId(courseId);
      setSyllabusError("");
      setSyllabusErrorForId(courseId);
      return true;
    } catch (error) {
      setSyllabusError(
        getErrorMessage(error, "Could not load the course syllabus."),
      );
      setSyllabusErrorForId(courseId);
      return false;
    } finally {
      if (!silent) setLoadingChapters(false);
    }
  };

  useEffect(() => {
    const controller = new AbortController();
    fetchChaptersAndLessons(controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) {
          setChapters(result.chapters);
          setLessons(result.lessons);
          setLoadedSyllabusCourseId(courseId);
          setSyllabusError("");
          setSyllabusErrorForId(courseId);
        }
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          setSyllabusError(
            getErrorMessage(error, "Could not load the course syllabus."),
          );
          setSyllabusErrorForId(courseId);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoadingChapters(false);
        }
      });

    return () => controller.abort();
  }, [courseId, fetchChaptersAndLessons]);

  const handleAddChapter = async (event) => {
    event.preventDefault();
    setChapterFeedback(null);

    if (!chapterTitle.trim()) {
      setChapterFeedback({
        type: "error",
        message: "Enter a lessons group title.",
      });
      return;
    }

    setCreatingChapter(true);
    try {
      await createChapter({
        courseId,
        title: chapterTitle,
      });

      setChapterTitle("");
      const refreshed = await reloadSyllabus();
      setChapterFeedback({
        type: refreshed ? "success" : "error",
        message: refreshed
          ? "Chapter added."
          : "Chapter added, but the syllabus could not refresh. Try reloading it.",
      });
    } catch (error) {
      setChapterFeedback({
        type: "error",
        message: getErrorMessage(error, "Could not create chapter."),
      });
    } finally {
      setCreatingChapter(false);
    }
  };

const handlePublishCourse = async () => {
  if (!currentCourse || currentCourse.status === "hidden") {
    return;
  }

  setPublishingCourse(true);
  setPublishFeedback(null);

  const newStatus =
    currentCourse.status === "draft"
      ? "published"
      : "draft";

  try {
    await publishCourse(courseId, newStatus);

    const refreshed = await reloadCourse();

    setPublishFeedback({
      type: refreshed ? "success" : "error",
      message: refreshed
        ? newStatus === "published"
          ? "Course published successfully."
          : "Course unpublished successfully."
        : newStatus === "published"
          ? "Course published, but its status could not refresh. Try reloading."
          : "Course unpublished, but its status could not refresh. Try reloading.",
    });
  } catch (error) {
    setPublishFeedback({
      type: "error",
      message: getErrorMessage(
        error,
        newStatus === "published"
          ? "Could not publish course."
          : "Could not unpublish course.",
      ),
    });
  } finally {
    setPublishingCourse(false);
  }
};

  const currentCourse = loadedCourseId === courseId ? course : null;
  const currentChapters = loadedSyllabusCourseId === courseId ? chapters : [];
  const currentLessons = loadedSyllabusCourseId === courseId ? lessons : {};
  const currentCourseError =
    courseErrorForId === courseId ? courseError : "";
  const currentSyllabusError =
    syllabusErrorForId === courseId ? syllabusError : "";
  const courseIsLoading =
    loadingCourse ||
    (loadedCourseId !== courseId && courseErrorForId !== courseId);
  const syllabusIsLoading =
    loadingChapters ||
    (loadedSyllabusCourseId !== courseId && syllabusErrorForId !== courseId);
  const courseThumbnail = currentCourse?.thumbnail_url || ielts_1;

  return (
    <div className="course-detail-container">
      <main className="course-detail-content">
        <BackNavigation to="/instructor-studio">
          Back to my courses
        </BackNavigation>

        {currentCourseError && (
          <div className="course-feedback course-feedback--error" role="alert">
            <span>{currentCourseError}</span>
            <button type="button" onClick={reloadCourse}>
              Retry
            </button>
          </div>
        )}

        {courseIsLoading && !currentCourse ? (
          <div className="course-loading-state" role="status" aria-live="polite">
            <span className="course-loading-state__spinner" aria-hidden="true" />
            <span>Loading course details…</span>
          </div>
        ) : (
          currentCourse && (
            <section className="course-main-info" aria-labelledby="course-title">
              <div className="course-thumb-large">
                <img src={courseThumbnail} alt="" />
              </div>

              <div className="course-summary">
                <h1 className="course-title-text" id="course-title">
                  {currentCourse.title}
                </h1>

                <div className="instructor-info">
                  <div className="author-avatar-placeholder" aria-hidden="true" />
                  <span className="author-name">Instructor</span>
                </div>

                <p className="course-description">
                  {currentCourse.description ||
                    "No course description has been added."}
                </p>

                <div className="course-meta-row">
                  <div className="meta-left">
                    {currentCourse.status && (
                      <span className="duration-text">
                        <strong>Status:</strong> {currentCourse.status}
                      </span>
                    )}

                    <div className="badges-group">
                      {currentCourse.category_name && (
                        <span className="badge badge-category">
                          {currentCourse.category_name}
                        </span>
                      )}
                      {currentCourse.status && (
                        <span className="badge badge-enrolled">
                          {currentCourse.status}
                        </span>
                      )}
                    </div>
                  </div>

                  <button
                    className="edit-course-btn"
                    type="button"
                    onClick={() => navigate(`/course/${courseId}/edit`)}
                  >
                    Edit Course
                  </button>
                </div>
              </div>
            </section>
          )
        )}
        {currentCourse && (
          <section
            className="course-publish-section"
            aria-labelledby="course-status-title"
          >
            <div className="course-publish-section__status">
              <h2 id="course-status-title">Course Status</h2>
              <span className={`course-status-badge course-status-badge--${currentCourse.status || "draft"}`}>
                {currentCourse.status || "Draft"}
              </span>
            </div>
<button
  className="publish-course-btn"
  type="button"
  onClick={handlePublishCourse}
  disabled={
    publishingCourse ||
    loadingCourse ||
    currentCourse.status === "hidden"
  }
>
  {publishingCourse
    ? currentCourse.status === "draft"
      ? "Publishing…"
      : "Unpublishing…"
    : currentCourse.status === "published"
      ? "Unpublish Course"
      : currentCourse.status === "hidden"
        ? "Course Hidden"
        : "Publish Course"}
</button>
          </section>
        )}

        {publishFeedback && (
          <p
            className={`course-feedback course-feedback--${publishFeedback.type}`}
            role={publishFeedback.type === "error" ? "alert" : "status"}
            aria-live="polite"
          >
            {publishFeedback.message}
          </p>
        )}

        {currentCourse?.prerequisite_text && (
          <section className="prerequisites-section">
            <h2>Prerequisites</h2>
            <ul>
              {currentCourse.prerequisite_text
                .split("\n")
                .filter((item) => item.trim())
                .map((item, index) => (
                  <li key={`${index}-${item}`}>
                    {item.replace(/^•\s*/, "")}
                  </li>
                ))}
            </ul>
          </section>
        )}

        <div className="course-tabs-nav" aria-label="Course sections">
          <button
            className={`tab-btn ${activeTab === "syllabus" ? "active" : ""}`}
            type="button"
            aria-pressed={activeTab === "syllabus"}
            onClick={() => setActiveTab("syllabus")}
          >
            Syllabus
          </button>
          <button
            className={`tab-btn ${activeTab === "materials" ? "active" : ""}`}
            type="button"
            aria-pressed={activeTab === "materials"}
            onClick={() => setActiveTab("materials")}
          >
            Materials / Links
          </button>
        </div>

        {activeTab === "syllabus" ? (
          <section aria-label="Course syllabus">
            {currentSyllabusError && (
              <div
                className="course-feedback course-feedback--error"
                role="alert"
              >
                <span>{currentSyllabusError}</span>
                <button
                  type="button"
                  onClick={reloadSyllabus}
                >
                  Retry
                </button>
              </div>
            )}

            <CourseManagerSyllabus
              chapters={currentChapters}
              lessons={currentLessons}
              loading={syllabusIsLoading}
              courseId={courseId}
              navigate={navigate}
              chapterTitle={chapterTitle}
              setChapterTitle={setChapterTitle}
              handleAddChapter={handleAddChapter}
              fetchChaptersAndLessons={reloadSyllabus}
              creatingChapter={creatingChapter}
              chapterFeedback={chapterFeedback}
              syllabusError={currentSyllabusError}
            />
          </section>
        ) : (
          <CourseManagerMaterial />
        )}
      </main>
    </div>
  );
}
