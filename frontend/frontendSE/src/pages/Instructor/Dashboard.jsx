
import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import InstructorStudio from "./InstructorStudio";
import "./Dashboard.css";

export default function Dashboard() {
    const navigate = useNavigate();

    const [pendingGradings, setPendingGradings] = useState([]);
    const [pendingLoading, setPendingLoading] = useState(true);
    const [pendingError, setPendingError] = useState("");

    useEffect(() => {
        const fetchPendingGradings = async () => {
            try {
                const response = await fetch(
                    "http://localhost:3000/instructor/assignment-submissions",
                    { credentials: "include" }
                );

                const result = await response.json();

                if (!response.ok) {
                    throw new Error(
                        result.message || "Failed to fetch submissions"
                    );
                }

                setPendingGradings(result.data || []);
            } catch (error) {
                console.error("Fetch pending gradings error:", error);
                setPendingError(error.message);
            } finally {
                setPendingLoading(false);
            }
        };

        fetchPendingGradings();
    }, []);

    const stats = [
        {
            id: 1,
            label: "Total Students",
            value: "1,248",
            subText: "+12% this month",
            type: "students",
            color: "#3b82f6",
            bg: "#dbeafe",
            icon: (
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                    <circle cx="9" cy="7" r="4" />
                    <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
                    <path d="M16 3.13a4 4 0 0 1 0 7.75" />
                </svg>
            )
        },
        {
            id: 2,
            label: "Active Courses",
            value: "6",
            subText: "2 in draft mode",
            type: "courses",
            color: "#a855f7",
            bg: "#f3e8ff",
            icon: (
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1-2.5-2.5Z" />
                    <path d="M4 19.5a2.5 2.5 0 0 1 2.5-2.5H20" />
                </svg>
            )
        },
        {
            id: 3,
            label: "Pending Grading",
            value: pendingLoading ? "..." : String(pendingGradings.length),
            subText: "Assignments awaiting grading",
            type: "pending",
            color: "#f97316",
            bg: "#ffedd5",
            icon: (
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <circle cx="12" cy="12" r="10" />
                    <polyline points="12 6 12 12 16 14" />
                </svg>
            )
        },
        {
            id: 4,
            label: "Average Rating",
            value: "4.9 / 5.0",
            subText: "128 total reviews",
            type: "rating",
            color: "#10b981",
            bg: "#d1fae5",
            icon: (
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                </svg>
            )
        }
    ];

    const weeklyChartData = [
        { day: "Mon", count: 24, height: "55%" },
        { day: "Tue", count: 42, height: "85%" },
        { day: "Wed", count: 18, height: "40%" },
        { day: "Thu", count: 50, height: "95%" },
        { day: "Fri", count: 32, height: "70%" },
        { day: "Sat", count: 15, height: "35%" },
        { day: "Sun", count: 28, height: "60%" }
    ];

    const topCourses = [
        { id: 1, name: "IELTS Academic Mastery 7.5+", students: 540, completion: 82 },
        { id: 2, name: "IELTS Speaking & Writing Band 8.0", students: 380, completion: 68 },
        { id: 3, name: "IELTS Listening & Reading Practice", students: 328, completion: 91 }
    ];

    return (
        <InstructorStudio>
            <div className="dashboard-container">

                <div className="dashboard-header-text">
                    <h1>Instructor Dashboard</h1>
                    <p>
                        Welcome back! Here is an overview of your IELTS
                        teaching performance and student activities.
                    </p>
                </div>

                {/* Statistics */}
                <div className="dashboard-stats-grid">
                    {stats.map(item => (
                        <div key={item.id} className="stat-card">
                            <div
                                className="stat-icon"
                                style={{
                                    backgroundColor: item.bg,
                                    color: item.color
                                }}
                            >
                                {item.icon}
                            </div>

                            <div className="stat-info">
                                <span className="stat-label">{item.label}</span>
                                <span className="stat-value">{item.value}</span>
                                <span className="stat-subtext">{item.subText}</span>
                            </div>
                        </div>
                    ))}
                </div>

                {/* Main dashboard */}
                <div className="dashboard-main-grid">

                    <div className="dashboard-col-left">

                        {/* Weekly activity */}
                        <div className="dash-card">
                            <div className="dash-card-header">
                                <h2>Weekly Submission Activity</h2>
                                <span className="badge-text">This Week</span>
                            </div>

                            <div className="chart-wrapper">
                                {weeklyChartData.map((bar, idx) => (
                                    <div key={idx} className="chart-bar-item">
                                        <div className="bar-container">
                                            <div
                                                className="bar-fill"
                                                style={{ height: bar.height }}
                                                title={`${bar.count} submissions`}
                                            />
                                        </div>
                                        <span className="bar-label">{bar.day}</span>
                                    </div>
                                ))}
                            </div>
                        </div>

                        {/* Pending grading */}
                        <div className="dash-card">
                            <div className="dash-card-header">
                                <h2>
                                    Pending Grading (
                                    {pendingLoading ? "..." : pendingGradings.length}
                                    )
                                </h2>
                            </div>

                            <div className="grading-list">
                                {pendingLoading ? (
                                    <p>Loading submissions...</p>
                                ) : pendingError ? (
                                    <p className="error-message">{pendingError}</p>
                                ) : pendingGradings.length === 0 ? (
                                    <p>No assignments awaiting grading.</p>
                                ) : (
                                    pendingGradings.map(item => (
                                        <div
                                            key={item.attempt_id}
                                            className="grading-item"
                                        >
                                            <div className="grading-left">
                                                <span className="skill-tag">
                                                    Assignment
                                                </span>

                                                <div className="grading-text">
                                                    <strong>
                                                        {item.assessment_title}
                                                    </strong>

                                                    <span>
                                                        Submitted by{" "}
                                                        <em>{item.learner_name}</em>
                                                    </span>

                                                    <span>
                                                        Course: {item.course_title}
                                                    </span>

                                                    <span>
                                                        Submitted:{" "}
                                                        {new Date(
                                                            item.submitted_at
                                                        ).toLocaleString()}
                                                    </span>
                                                </div>
                                            </div>

                                            <button
                                                className="grade-now-btn"
                                                onClick={() =>
                                                    navigate(
                                                        `/instructor/assignment-attempts/${item.attempt_id}`
                                                    )
                                                }
                                            >
                                                Grade Now
                                            </button>
                                        </div>
                                    ))
                                )}
                            </div>
                        </div>
                    </div>

                    <div className="dashboard-col-right">

                        {/* Top courses */}
                        <div className="dash-card">
                            <div className="dash-card-header">
                                <h2>Top Performing Courses</h2>
                            </div>

                            <div className="top-courses-list">
                                {topCourses.map(course => (
                                    <div key={course.id} className="top-course-item">
                                        <div className="top-course-info">
                                            <strong>{course.name}</strong>
                                            <span>
                                                {course.students} students enrolled
                                            </span>
                                        </div>

                                        <div className="completion-bar-wrapper">
                                            <div className="completion-bar">
                                                <div
                                                    className="completion-fill"
                                                    style={{
                                                        width: `${course.completion}%`
                                                    }}
                                                />
                                            </div>
                                            <span className="completion-percent">
                                                {course.completion}%
                                            </span>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>

                        {/* Tip */}
                        <div className="dash-card notice-card">
                            <div className="notice-icon">💡</div>
                            <div className="notice-content">
                                <h3>Pro Tip for IELTS Instructors</h3>
                                <p>
                                    Providing feedback within 24 hours increases
                                    student retention and satisfaction rate.
                                </p>
                            </div>
                        </div>

                    </div>
                </div>
            </div>
        </InstructorStudio>
    );
}
