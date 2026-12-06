import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useAuth } from "../../hooks/Authentication/useAuth";
import CourseCard from "../../components/Homepage/CourseCard";
import CourseFilter from "../../components/Homepage/CourseFilter";
import { getCourses, getEnrolledCourses } from "../../services/courseService";
import "./HomePage.css";

const COURSE_PAGE_SIZE = 9;
const SKELETON_COUNT = 6;

function getCourseQueryKey(search, skill, band) {
  return JSON.stringify([search, skill, band]);
}

function CourseSkeleton() {
  return (
    <div className="course-skeleton" aria-hidden="true">
      <div className="course-skeleton__cover" />
      <div className="course-skeleton__line course-skeleton__line--short" />
      <div className="course-skeleton__line" />
      <div className="course-skeleton__line course-skeleton__line--medium" />
    </div>
  );
}

export default function HomePage() {
  const { user, isAuthLoading } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const search = searchParams.get("search") ?? "";
  const skill = searchParams.get("skill") ?? "";
  const band = skill ? (searchParams.get("band") ?? "") : "";
  const queryKey = getCourseQueryKey(search, skill, band);
  const [retryCount, setRetryCount] = useState(0);
  const requestKey = `${queryKey}:${retryCount}`;
  const [catalog, setCatalog] = useState({ courses: [], total: 0 });
  const [loadedQuery, setLoadedQuery] = useState(null);
  const [courseError, setCourseError] = useState(null);
  const [enrollmentMap, setEnrollmentMap] = useState({});
  const [enrollmentsLoadedFor, setEnrollmentsLoadedFor] = useState(null);
  const [enrollmentError, setEnrollmentError] = useState("");

  const isLoading = loadedQuery !== requestKey;
  const isLearner = user?.role === "learner";
  const enrollmentInfoReady =
    !isLearner || enrollmentsLoadedFor === String(user?.id);

  useEffect(() => {
    const controller = new AbortController();
    getCourses({
      search,
      skill,
      band,
      page: 1,
      limit: COURSE_PAGE_SIZE,
      signal: controller.signal,
    })
      .then((result) => {
        setCatalog({ courses: result.courses, total: result.total });
        setLoadedQuery(requestKey);
        setCourseError(null);
      })
      .catch((error) => {
        if (error.name !== "AbortError") {
          setCourseError({ queryKey: requestKey, message: error.message });
          setLoadedQuery(requestKey);
        }
      });

    return () => controller.abort();
  }, [band, requestKey, search, skill]);

  useEffect(() => {
    if (isAuthLoading) return undefined;
    if (!isLearner || !user?.id) {
      void Promise.resolve().then(() => {
        setEnrollmentsLoadedFor(null);
        setEnrollmentMap({});
        setEnrollmentError("");
      });
      return undefined;
    }

    const controller = new AbortController();
    const userId = String(user.id);
    getEnrolledCourses(userId, { signal: controller.signal })
      .then((courses) => {
        setEnrollmentMap(
          Object.fromEntries(courses.map((course) => [String(course.id), course])),
        );
        setEnrollmentsLoadedFor(userId);
        setEnrollmentError("");
      })
      .catch((error) => {
        if (error.name !== "AbortError") {
          setEnrollmentMap({});
          setEnrollmentsLoadedFor(userId);
          setEnrollmentError(error.message);
        }
      });

    return () => controller.abort();
  }, [isAuthLoading, isLearner, user?.id]);

  const activeFilters = useMemo(() => {
    const filters = [];
    if (skill) filters.push({ key: "skill", label: `Skill: ${skill}` });
    if (band) filters.push({ key: "band", label: `Band: ${band}` });
    return filters;
  }, [band, skill]);

  function handleFilterChange(name, value) {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(name, value);
    else next.delete(name);
    if (name === "skill" && !value) next.delete("band");
    next.delete("page");
    setSearchParams(next);
  }

  function clearFilters() {
    const next = new URLSearchParams(searchParams);
    next.delete("skill");
    next.delete("band");
    next.delete("page");
    setSearchParams(next);
  }

  const visibleError =
    courseError?.queryKey === requestKey ? courseError.message : "";

  return (
    <main className="home-page">


      <section
        className="home-catalog"
        id="recommended-courses"
        aria-labelledby="catalog-title"
        aria-busy={isLoading}
      >
        <div className="home-catalog__heading">
          <div>
            <h2 id="catalog-title">
              {search ? `Courses matching “${search}”` : "Recommended courses"}
            </h2>
            <p className="home-catalog__description">
              Explore courses by IELTS skill and target band.
            </p>
          </div>
         
        </div>

        
          <CourseFilter skill={skill} band={band} onChange={handleFilterChange} />

        <div className="home-results-summary" aria-live="polite">
          <p>
            {isLoading
              ? "Updating courses…"
              : `${catalog.total} ${catalog.total === 1 ? "course" : "courses"} found`}
          </p>
          {activeFilters.length > 0 && (
            <div className="home-active-filters" aria-label="Active filters">
              {activeFilters.map((filter) => (
                <button
                  className="home-filter-chip"
                  key={filter.key}
                  onClick={() => handleFilterChange(filter.key, "")}
                  type="button"
                  aria-label={`Remove ${filter.label} filter`}
                >
                  {filter.label} <span aria-hidden="true">×</span>
                </button>
              ))}
              <button className="home-clear-filters" onClick={clearFilters} type="button">
                Clear filters
              </button>
            </div>
          )}
        </div>

        {visibleError && (
          <div className="home-state home-state--error" role="alert">
            <h3>We couldn’t load courses</h3>
            <p>{visibleError}</p>
            <button type="button" onClick={() => setRetryCount((count) => count + 1)}>
              Try again
            </button>
          </div>
        )}

        {isLoading && catalog.courses.length === 0 && (
          <div className="course-grid" aria-label="Loading courses">
            {Array.from({ length: SKELETON_COUNT }, (_, index) => (
              <CourseSkeleton key={index} />
            ))}
          </div>
        )}

        {!visibleError && !isLoading && catalog.courses.length === 0 && (
          <div className="home-state home-state--empty">
            <h3>No matching courses</h3>
            <p>
              {activeFilters.length
                ? "Try changing or clearing your filters to see more courses."
                : "There are no courses available right now. Please check back soon."}
            </p>
            {activeFilters.length > 0 && (
              <button type="button" onClick={clearFilters}>Clear filters</button>
            )}
          </div>
        )}

        {!visibleError && catalog.courses.length > 0 && (
          <section className="course-grid" aria-label="Recommended IELTS courses">
            {catalog.courses.map((course) => (
              <CourseCard
                key={course.id}
                course={course}
                enrollment={
                  isLearner && enrollmentInfoReady
                    ? enrollmentMap[String(course.id)]
                    : undefined
                }
              />
            ))}
          </section>
        )}

        {enrollmentError && (
          <p className="home-enrollment-note" role="status">
            Course progress is temporarily unavailable. Course pages are still accessible.
          </p>
        )}
        {catalog.total > COURSE_PAGE_SIZE && (
          <div className="home-catalog__footer">
            <span>Showing {catalog.courses.length} of {catalog.total} courses</span>
            <Link to={`/courses${searchParams.size ? `?${searchParams.toString()}` : ""}`}>
              See all {catalog.total} courses
            </Link>
          </div>
        )}
      </section>
    </main>
  );
}
