import { useState } from "react";
import { Link } from "react-router-dom";
import { getCourseThumbnailUrl } from "../../services/courseService";
import "./CourseCard.css";

function CourseCover({ thumbnail, title, category }) {
  const [imageUnavailable, setImageUnavailable] = useState(!thumbnail);
  const imageUrl = getCourseThumbnailUrl(thumbnail);

  if (!imageUrl || imageUnavailable) {
    return (
      <div
        className="course-card__cover course-card__cover--fallback"
        role="img"
        aria-label={`${category || "IELTS"} course cover for ${title}`}
      >
        <span className="course-card__cover-kicker">{category || "IELTS COURSE"}</span>
        <span className="course-card__cover-mark" aria-hidden="true">IELTS</span>
        <span className="course-card__cover-title">{title}</span>
      </div>
    );
  }

  return (
    <img
      className="course-card__cover"
      src={imageUrl}
      alt={`${title} course cover`}
      onError={() => setImageUnavailable(true)}
    />
  );
}

function getCourseLevel(course) {
  const skills = Array.isArray(course.course_skills) ? course.course_skills : [];
  const firstSkill = skills[0];
  if (firstSkill?.band != null) return `Band ${Number(firstSkill.band).toFixed(1)}`;
  if (course.band != null) return `Band ${Number(course.band).toFixed(1)}`;
  return "All levels";
}

export default function CourseCard({ course, enrollment }) {
  const activeEnrollment = enrollment?.enrollment_status === "active";
  const completedEnrollment = enrollment?.enrollment_status === "completed";
  const totalLessons = Number(enrollment?.lesson_count ?? course.lesson_count) || 0;
  const completedLessons = Math.min(
    totalLessons,
    Number(enrollment?.completed_lessons) || 0,
  );
  const progress = totalLessons
    ? Math.round((completedLessons / totalLessons) * 100)
    : 0;
  const action = activeEnrollment
    ? "Continue learning"
    : completedEnrollment
      ? "Review course"
      : "View course";

  return (
    <Link className="course-card" to={`/courses/${course.id}`}>
      <div className="course-card__media">
        <CourseCover
          key={course.thumbnail_url || course.id}
          thumbnail={course.thumbnail_url}
          title={course.title}
          category={course.category_name}
        />
        <span className="course-card__category">
          {course.category_name || "IELTS"}
        </span>
        {course.is_featured && (
          <span className="course-card__featured">Featured</span>
        )}
      </div>
      <div className="course-card__body">
        <div className="course-card__metadata">
          <span>{getCourseLevel(course)}</span>
          {totalLessons > 0 && (
            <span>{totalLessons} {totalLessons === 1 ? "lesson" : "lessons"}</span>
          )}
        </div>
        <h2 className="course-card__title">{course.title}</h2>
        <p className="course-card__instructor">
          <img
            className="course-card__avatar"
            src="/course-assets/instructor-avatar.svg"
            alt=""
          />
          <span>{course.instructor_name || course.instructor || "IELTS Trainer instructor"}</span>
        </p>
        {activeEnrollment && totalLessons > 0 && (
          <div className="course-card__progress">
            <div className="course-card__progress-label">
              <span>{completedLessons} of {totalLessons || "—"} lessons complete</span>
              <span>{progress}%</span>
            </div>
            <div
              className="course-card__progress-track"
              role="progressbar"
              aria-label={`${course.title} progress`}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={progress}
            >
              <span style={{ width: `${progress}%` }} />
            </div>
            {enrollment?.next_lesson_title && (
              <span className="course-card__next-lesson">
                Next: {enrollment.next_lesson_title}
              </span>
            )}
          </div>
        )}
        <span className="course-card__action">
          {action}
        </span>
      </div>
    </Link>
  );
}
