
const API_URL = 'http://localhost:3000';

// Fetch all registered accounts
export async function getAllAccounts() {
  const response = await fetch(`${API_URL}/accounts`);

  if (!response.ok) {
    throw new Error('Failed to fetch accounts');
  }

  const result = await response.json();

  return result.accounts;
}

// Fetch all courses
export async function getAllCourses() {
   const response = await fetch(
    `${API_URL}/courses/admin/all`,
    {
      credentials: 'include',
    }
  );

  if (!response.ok) {
    throw new Error('Failed to fetch courses');
  }

  const result = await response.json();

  return result.courses;
}


// admin hide or unhide course
export async function updateCourseModerationStatus(courseId, status) {
  const response = await fetch(
    `${API_URL}/courses/${courseId}/moderation-status`,
    {
      method: "PATCH",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ status }),
    },
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.message || "Failed to update course status");
  }

  return data.data;
}