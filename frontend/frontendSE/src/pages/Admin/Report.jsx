import { useEffect, useState } from "react";
import "./Report.css";
import Table from "../../components/Admin/Table";

const STATUS_FILTERS = ["pending", "resolved", "dismissed", "all"];

export default function Report() {
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [statusFilter, setStatusFilter] = useState("pending");

  const [selectedReport, setSelectedReport] = useState(null);
  const [resolutionNote, setResolutionNote] = useState("");
  const [reviewing, setReviewing] = useState(false);

  async function fetchReports() {
    try {
      setLoading(true);
      setError("");

      const response = await fetch(
        "http://localhost:3000/courses/reports?limit=20&offset=0",
        {
          method: "GET",
          credentials: "include",
        },
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.message || "Failed to load reports.",
        );
      }

      setReports(data.data || []);
    } catch (err) {
      setError(
        err.message || "Failed to load reports.",
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchReports();
  }, []);

  // Only the rows matching the selected status tab go to the table
  const filteredReports = reports.filter((report) => {
    if (statusFilter === "all") return true;

    return (
      String(report.status || "").toLowerCase() === statusFilter
    );
  });

  function openReview(reportId) {
    const report = reports.find(
      (item) => String(item.id) === String(reportId),
    );

    if (!report) {
      setError("Report not found.");
      return;
    }

    setSelectedReport(report);
    setResolutionNote("");
    setError("");
  }

  function closeReview() {
    if (reviewing) return;

    setSelectedReport(null);
    setResolutionNote("");
  }

  async function submitReview(decision) {
    if (!selectedReport) return;

    const note = resolutionNote.trim();

    if (!note) {
      setError("Please enter a resolution note.");
      return;
    }

    try {
      setReviewing(true);
      setError("");

      const response = await fetch(
        `http://localhost:3000/courses/reports/${selectedReport.id}/review`,
        {
          method: "PATCH",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            decision,
            resolution_note: note,
          }),
        },
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.message || "Failed to review report.",
        );
      }

      setSelectedReport(null);
      setResolutionNote("");

      await fetchReports();
    } catch (err) {
      setError(
        err.message || "Failed to review report.",
      );
    } finally {
      setReviewing(false);
    }
  }

  return (
    <div className="report">
      <div className="admin-page-header">
        <h1>Reported Items</h1>
        <p>Review content reported by learners.</p>
      </div>

      <div className="report-filters">
        {STATUS_FILTERS.map((status) => (
          <button
            key={status}
            type="button"
            className={`report-filter-btn ${
              statusFilter === status ? "active" : ""
            }`}
            onClick={() => setStatusFilter(status)}
          >
            {status.charAt(0).toUpperCase() + status.slice(1)}
          </button>
        ))}
      </div>

      {loading && <p>Loading reports...</p>}

      {error && (
        <p className="report-error">
          {error}
        </p>
      )}

      {!loading && (
        <Table
          tableName="All Reported Items"
          data={filteredReports}
          onReview={openReview}
        />
      )}

      {selectedReport && (
        <div className="report-review-overlay">
          <div className="report-review-panel">

            <div className="report-review-header">
              <div>
                <h2>
                  Review Report #{selectedReport.id}
                </h2>

                <p>
                  Review the reported content and record
                  your decision.
                </p>
              </div>

              <button
                type="button"
                className="report-close-btn"
                onClick={closeReview}
                disabled={reviewing}
              >
                ×
              </button>
            </div>

            <div className="report-review-content">

              <div className="report-detail">
                <span>Reporter</span>
                <strong>
                  #{selectedReport.reporter_id}
                </strong>
              </div>

              <div className="report-detail">
                <span>Course</span>
                <strong>
                  {selectedReport.course_id
                    ? `#${selectedReport.course_id}`
                    : "N/A"}
                </strong>
              </div>

              {selectedReport.lesson_id && (
                <div className="report-detail">
                  <span>Lesson</span>
                  <strong>
                    #{selectedReport.lesson_id}
                  </strong>
                </div>
              )}

              <div className="report-detail">
                <span>Status</span>
                <strong>
                  {selectedReport.status}
                </strong>
              </div>

              <div className="report-detail">
                <span>Reported At</span>
                <strong>
                  {selectedReport.created_at
                    ? new Date(
                        selectedReport.created_at,
                      ).toLocaleString()
                    : "N/A"}
                </strong>
              </div>

              <div className="report-reason">
                <span>Reason</span>

                <p>
                  {selectedReport.reason}
                </p>
              </div>

              <div className="report-note">
                <label htmlFor="resolution-note">
                  Resolution note
                </label>

                <textarea
                  id="resolution-note"
                  value={resolutionNote}
                  onChange={(e) =>
                    setResolutionNote(e.target.value)
                  }
                  placeholder="Explain why this report is being resolved or dismissed..."
                  rows={5}
                  maxLength={2000}
                  disabled={reviewing}
                />

                <small>
                  {resolutionNote.length}/2000
                </small>
              </div>
            </div>

            <div className="report-review-actions">

              <button
                type="button"
                onClick={closeReview}
                disabled={reviewing}
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={() =>
                  submitReview("dismiss")
                }
                disabled={reviewing}
              >
                {reviewing
                  ? "Processing..."
                  : "Dismiss Report"}
              </button>

              <button
                type="button"
                onClick={() =>
                  submitReview("resolve")
                }
                disabled={reviewing}
              >
                {reviewing
                  ? "Processing..."
                  : "Resolve Report"}
              </button>

            </div>
          </div>
        </div>
      )}
    </div>
  );
}