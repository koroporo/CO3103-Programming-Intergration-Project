import { useEffect, useState } from "react";
import "./Report.css";
import Table from "../../components/Admin/Table";

export default function Report() {
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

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
      setError(err.message || "Failed to load reports.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchReports();
  }, []);

  return (
    <div className="report">
      <div className="admin-page-header">
        <h1>Reported Items</h1>
        <p>Review content reported by learners.</p>
      </div>

      {loading && <p>Loading reports...</p>}

      {error && (
        <p className="report-error">
          {error}
        </p>
      )}

      {!loading && !error && (
        <Table
          tableName="All Reported Items"
          data={reports}
        />
      )}
    </div>
  );
}
