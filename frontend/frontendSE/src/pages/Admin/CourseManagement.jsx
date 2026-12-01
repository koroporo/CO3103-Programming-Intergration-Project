
import './CourseManagement.css';
import { useState, useEffect } from 'react';
import { getAllCourses, updateCourseModerationStatus } from '../../services/adminServices';
import Table from '../../components/Admin/Table';

export default function CourseManagement() {
  const [courses, setCourses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    async function fetchCourses() {
      try {
        const data = await getAllCourses();
        setCourses(data);
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    }

    fetchCourses();
  }, []);

const handleModerationStatus = async (
  courseId,
  newStatus
) => {
  try {
    const updatedCourse =
      await updateCourseModerationStatus(
        courseId,
        newStatus
      );

    setCourses((prevCourses) =>
      prevCourses.map((course) =>
        course.id === courseId
          ? {
              ...course,
              status: updatedCourse.status,
            }
          : course
      )
    );
  } catch (err) {
    setError(err.message);
  }
};

  return (
    <div className="course-management">
      <div className="admin-page-header">
        <h1>Course Management</h1>
        <p>
          Review course approvals, publish status,
          ratings, and active enrollments.
        </p>
      </div>

      {loading && <p>Loading courses...</p>}

      {error && <p>Error: {error}</p>}

      {!loading && !error && (
        <Table
          tableName="Courses Moderation"
          data={courses}
          onReview={handleModerationStatus}
        />
      )}
    </div>
  );
}
