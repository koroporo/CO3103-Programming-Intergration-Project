
import React, { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

export default function AssignmentGrading() {
    const { attemptId } = useParams();
    const navigate = useNavigate();

    const [submission, setSubmission] = useState(null);
    const [grades, setGrades] = useState({});
    const [overallFeedback, setOverallFeedback] = useState("");

    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");

    // Fetch submission details
    useEffect(() => {
        const fetchSubmission = async () => {
            try {
                const response = await fetch(
                    `http://localhost:3000/instructor/assignment-attempts/${attemptId}`,
                    {
                        credentials: "include"
                    }
                );

                const result = await response.json();

                if (!response.ok) {
                    throw new Error(
                        result.message || "Failed to fetch submission"
                    );
                }

                // Your GET response returns { data: {...} }
                setSubmission(result.data);

                // Initialize existing grades and feedback
                const initialGrades = {};

                result.data.questions.forEach(question => {
                    initialGrades[question.attempt_question_id] = {
                        mark: question.awarded_points ?? "",
                        feedback: question.feedback ?? ""
                    };
                });

                setGrades(initialGrades);
                setOverallFeedback(result.data.overall_feedback ?? "");

            } catch (err) {
                console.error(err);
                setError(err.message);
            } finally {
                setLoading(false);
            }
        };

        fetchSubmission();
    }, [attemptId]);

    // Update a question's mark or feedback
    const updateGrade = (questionId, field, value) => {
        setGrades(prev => ({
            ...prev,
            [questionId]: {
                ...prev[questionId],
                [field]: value
            }
        }));
    };

    // Submit grading
    const handleSubmit = async () => {
        try {
            if (!submission?.questions?.length) {
                throw new Error("No questions found.");
            }

            // Validate and prepare question grades
            const answers = submission.questions.map(question => {
                const questionId = question.attempt_question_id;
                const grade = grades[questionId] || {};

                if (
                    grade.mark === "" ||
                    grade.mark === undefined ||
                    !Number.isFinite(Number(grade.mark))
                ) {
                    throw new Error(
                        `Please enter a valid mark for question ${question.position}.`
                    );
                }

                const mark = Number(grade.mark);

                if (mark < 0 || mark > Number(question.max_points)) {
                    throw new Error(
                        `Question ${question.position}: mark must be between 0 and ${question.max_points}.`
                    );
                }

                return {
                    attempt_question_id: questionId,
                    awarded_points: mark,
                    feedback: grade.feedback || ""
                };
            });

            setSaving(true);

            const response = await fetch(
                `http://localhost:3000/instructor/assignment-attempts/${attemptId}/grade`,
                {
                    method: "PATCH",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    credentials: "include",
                    body: JSON.stringify({
                        answers,
                        feedback: overallFeedback
                    })
                }
            );

            const result = await response.json();

            if (!response.ok) {
                throw new Error(
                    result.message || "Failed to submit grade"
                );
            }

            alert("Assignment graded successfully!");

            navigate("/dashboard");

        } catch (err) {
            console.error(err);
            alert(err.message);
        } finally {
            setSaving(false);
        }
    };

    if (loading) {
        return <div className="grading-page">Loading submission...</div>;
    }

    if (error) {
        return (
            <div className="grading-page">
                <p>Error: {error}</p>
                <button onClick={() => navigate("/dashboard")}>
                    Back to Dashboard
                </button>
            </div>
        );
    }

    if (!submission) {
        return <div>Submission not found.</div>;
    }

    return (
        <div className="grading-page">

            <button
                className="back-button"
                onClick={() => navigate("/dashboard")}
            >
                ← Back to Dashboard
            </button>

            {/* Submission information */}
            <div className="grading-header">
                <h1>Grade Assignment</h1>

                <h2>{submission.assessment_title}</h2>

                <p>
                    <strong>Student:</strong> {submission.learner_name}
                </p>

                <p>
                    <strong>Email:</strong> {submission.learner_email}
                </p>

                <p>
                    <strong>Course:</strong> {submission.course_title}
                </p>

                <p>
                    <strong>Attempt:</strong> {submission.attempt_number}
                </p>

                <p>
                    <strong>Submitted:</strong>{" "}
                    {new Date(submission.submitted_at).toLocaleString()}
                </p>
            </div>

            {/* Questions */}
            <div className="grading-questions">

                {submission.questions.map((question, index) => {
                    const questionId = question.attempt_question_id;

                    return (
                        <div
                            key={questionId}
                            className="grading-question-card"
                        >
                            <h3>Question {index + 1}</h3>

                            <p className="question-prompt">
                                {question.prompt}
                            </p>

                            {question.media_url && (
                                <div>
                                    <a
                                        href={question.media_url}
                                        target="_blank"
                                        rel="noreferrer"
                                    >
                                        View question media
                                    </a>
                                </div>
                            )}

                            {/* Student answer */}
                            <div className="student-answer">
                                <h4>Student's Answer</h4>

                                <p>
                                    {question.text || "No answer provided."}
                                </p>
                            </div>

                            {/* Mark */}
                            <div className="grade-input">
                                <label>
                                    Mark (Maximum: {question.max_points})
                                </label>

                                <input
                                    type="number"
                                    min="0"
                                    max={question.max_points}
                                    step="0.01"
                                    value={grades[questionId]?.mark ?? ""}
                                    onChange={e =>
                                        updateGrade(
                                            questionId,
                                            "mark",
                                            e.target.value
                                        )
                                    }
                                    placeholder="Enter mark"
                                />
                            </div>

                            {/* Question feedback */}
                            <div className="feedback-input">
                                <label>Question Feedback</label>

                                <textarea
                                    rows={4}
                                    value={
                                        grades[questionId]?.feedback ?? ""
                                    }
                                    onChange={e =>
                                        updateGrade(
                                            questionId,
                                            "feedback",
                                            e.target.value
                                        )
                                    }
                                    placeholder="Write feedback for this answer..."
                                />
                            </div>
                        </div>
                    );
                })}

            </div>

            {/* Overall feedback */}
            <div className="overall-feedback">
                <h3>Overall Feedback</h3>

                <textarea
                    rows={5}
                    value={overallFeedback}
                    onChange={e => setOverallFeedback(e.target.value)}
                    placeholder="Write overall feedback for this assignment..."
                />
            </div>

            {/* Submit */}
            <button
                className="submit-grade-button"
                onClick={handleSubmit}
                disabled={saving}
            >
                {saving ? "Submitting..." : "Submit Grade"}
            </button>

        </div>
    );
}
