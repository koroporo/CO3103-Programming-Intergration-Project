import React, { useEffect, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import "./InstructorStudio.css";
import ielts_1 from "../../assets/ielts_1.jpg"; 
export default function InstructorStudio({ children }) {
    const navigate = useNavigate();
    const location = useLocation();

    const [courses, setCourses] = useState([]);
    const [loading, setLoading] = useState(true);
    useEffect(() => {
    const fetchInstructorCourses = async () => {
        try {
            const response = await fetch(
                "http://localhost:3000/courses/instructor",
                {
                    credentials: "include"
                }
            );

            if (!response.ok) {
                throw new Error("Failed to fetch instructor courses");
            }

            const data = await response.json();
            setCourses(data);
        } catch (error) {
            console.error(error);
        } finally {
            setLoading(false);
        }
    };

    fetchInstructorCourses();
}, []);

    // Kiểm tra URL hiện tại để bật trạng thái active cho nút sidebar tương ứng
    const getActiveTab = () => {
        if (location.pathname.includes("/dashboard")) return "dashboard";
        if (location.pathname.includes("/interaction-manager")) return "interaction-manager";
        return "my-courses";
    };

    const activeTab = getActiveTab();

    return (
        <div className="studio-container">
            {/* ================= MAIN BODY (SIDEBAR + CONTENT) ================= */}
            <div className="studio-body">
                
                {/* ---------- SIDEBAR NAVIGATION ---------- */}
                <aside className="studio-sidebar">
                    <span className="nav-title">NAVIGATION</span>
                    <nav className="nav-menu">
                        {/* 1. My Courses */}
                        
                        {/* CHỖ NÀY DISPLAY COURSE CỦA INSTRUCTOR*/}




                        <button 
                            className={`nav-item ${activeTab === "my-courses" ? "active" : ""}`}
                            onClick={() => navigate("/instructor-studio")}
                        >
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1-2.5-2.5Z"></path>
                                <path d="M4 19.5a2.5 2.5 0 0 1 2.5-2.5H20"></path>
                            </svg>
                            <span>My Courses</span>
                        </button>

                        {/* 2. Dashboard */}





                         {/* NÀY TỪ TỪ*/}    





                        <button 
                            className={`nav-item ${activeTab === "dashboard" ? "active" : ""}`}
                            onClick={() => navigate("/dashboard")}
                        >
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                <rect x="3" y="3" width="7" height="7"></rect>
                                <rect x="14" y="3" width="7" height="7"></rect>
                                <rect x="14" y="14" width="7" height="7"></rect>
                                <rect x="3" y="14" width="7" height="7"></rect>
                            </svg>
                            <span>Dashboard</span>
                        </button>

                    </nav>
                </aside>

                {/* ---------- CONTENT AREA ---------- */}
                <main className="studio-content">
                    {/* Nếu có component con truyền vào (như QuizManager) thì hiển thị, ngược lại hiển thị nội dung My Courses mặc định */}
                    {children ? (
    children
) : (
    <div className="tab-content">
        <section className="courses-section">

            {loading ? (
                <p>Loading courses...</p>
            ) : courses.length === 0 ? (
                <p>No courses found.</p>
            ) : (
                <div className="recent-list">

                    {courses.map((course) => (
                        <div
                            key={course.id}
                            className="course-item"
                            onClick={() => navigate(`/course-manager/${course.id}`)}
                            style={{ cursor: "pointer" }}
                        >
                            <div className="course-thumb">
                                {course.thumbnail_url ? (
                                    <img
                                        src={course.thumbnail_url}
                                        alt={course.title}
                                    />
                                ) : (
                                    <img
                                        src={ielts_1}
                                        alt={course.title}
                                    />
                                )}
                            </div>

                            <div className="course-title">
                                {course.title}
                            </div>
                        </div>
                    ))}

                </div>
            )}

        </section>
    </div>
)}
                </main>

            </div>
        </div>
    );
}