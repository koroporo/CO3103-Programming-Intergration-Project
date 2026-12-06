import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import CourseCard from '../../components/Homepage/CourseCard';
import { getCourses } from '../../services/courseService';
import CourseFilter from '../../components/Homepage/CourseFilter';
import './HomePage.css';

const PAGE_SIZE = 6;

export default function SearchResultsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const search = searchParams.get('search') ?? '';
  const skill = searchParams.get('skill') ?? '';
  const band = skill ? (searchParams.get('band') ?? '') : '';
  const page = Math.max(1, parseInt(searchParams.get('page'), 10) || 1);
  const [courses, setCourses] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();

    getCourses({ search, skill, band, page, limit: PAGE_SIZE, signal: controller.signal })
      .then((result) => {
        setCourses(result.courses);
        setTotal(result.total);
      })
      .catch((requestError) => {
        if (requestError.name !== 'AbortError') setError(requestError.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [search, skill, band, page]);
  function updateFilter(name, value) {
    const next = new URLSearchParams(searchParams);
    if (value) {
      next.set(name, value);
    } else {
      next.delete(name);
    }
    if (name === 'skill' && !value) {
      next.delete('band');
    }
    next.delete('page');
    setSearchParams(next);
  }
  function goToPage(newPage) {
    const next = new URLSearchParams(searchParams);
    next.set('page', String(newPage));
    setSearchParams(next);
    window.scrollTo(0, 0);
  }
  function clearFilters() {
    const next = new URLSearchParams();
    if (search) next.set("search", search);
    setSearchParams(next);
  }
  const totalPages = Math.ceil(total / PAGE_SIZE);
  const activeFilters = [
    ...(skill ? [{ key: "skill", label: `Skill: ${skill}` }] : []),
    ...(band ? [{ key: "band", label: `Band: ${band}` }] : []),
  ];
  return (
    <div className="home-page">
      <header className="home-catalog__heading">
        <div>
          <h1>{search ? `Results for “${search}”` : "All courses"}</h1>
        </div>
      </header>
  
        <CourseFilter skill={skill} band={band} onChange={updateFilter} />
      {!loading && !error && (
        <div className="home-results-summary">
          <p>{total} {total === 1 ? "course" : "courses"} found</p>
          {activeFilters.length > 0 && (
            <div className="home-active-filters" aria-label="Active filters">
              {activeFilters.map((filter) => (
                <button
                  className="home-filter-chip"
                  key={filter.key}
                  onClick={() => updateFilter(filter.key, "")}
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
      )}

      {loading && <p role="status">Loading courses…</p>}
      {error && <div className="home-state home-state--error" role="alert"><p>{error}</p></div>}
      {!loading && !error && courses.length === 0 && (
        <div>
          <h3>No matching courses</h3>
          <p>Try changing or clearing the search and filters.</p>
        </div>
      )}

      <section className="course-grid" aria-label="Search results">
        {courses.map((course) => (
            <CourseCard key={course.id} course={course} />
        ))}
      </section>
      {total > PAGE_SIZE && (
        <nav aria-label="Course pages">
          <button
            type="button"
            disabled={page <= 1 || loading}
            onClick={() => goToPage(page - 1)}
          >
            Previous
          </button>
          <span>
            {' '}Page {page} of {totalPages}{' '}
          </span>
          <button
            type="button"
            disabled={page >= totalPages || loading}
            onClick={() => goToPage(page + 1)}
          >
            Next
          </button>
        </nav>
      )}
    </div>
  );
}