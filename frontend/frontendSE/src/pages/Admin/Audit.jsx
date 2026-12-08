
import { useEffect, useState } from 'react';
import './Audit.css';
import Table from '../../components/Admin/Table';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000';

export default function Audit() {
  const [auditLogs, setAuditLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();

    const fetchAuditLogs = async () => {
      try {
        setLoading(true);
        setError('');

        const response = await fetch(
          `${API_URL}/audit-logs?limit=100&offset=0`,
          {
            method: 'GET',
            credentials: 'include',
            headers: {
              Accept: 'application/json',
            },
            signal: controller.signal,
          }
        );

        const result = await response.json();

        if (!response.ok) {
          throw new Error(
            result.message || 'Failed to fetch audit logs'
          );
        }

        const formattedLogs = (result.data || []).map((log) => ({
          id: log.id,
          actor_id: log.actor_id,
          actor_name: log.actor?.full_name || 'Unknown',
          actor_email: log.actor?.email || '-',
          actor_role: log.actor?.role || '-',
          action: log.action,
          entity_type: log.entity_type,
          entity_id: log.entity_id,
          before_data: log.before_data
            ? JSON.stringify(log.before_data)
            : '-',
          after_data: log.after_data
            ? JSON.stringify(log.after_data)
            : '-',
          reason: log.reason || '-',
          created_at: log.created_at
            ? new Date(log.created_at).toLocaleString()
            : '-',
        }));

        setAuditLogs(formattedLogs);
      } catch (err) {
        if (err.name !== 'AbortError') {
          console.error('Error fetching audit logs:', err);
          setError(err.message || 'Something went wrong');
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    fetchAuditLogs();

    return () => controller.abort();
  }, []);

  return (
    <div className="audit">
      <div className="admin-page-header">
        <h1>Audit Logs</h1>
        <p>
          Track operational activity and administrative actions.
        </p>
      </div>

      {loading && (
        <p>Loading audit logs...</p>
      )}

      {error && (
        <p className="audit-error">{error}</p>
      )}

      {!loading && !error && (
        <Table
          tableName="Audit Activity Logs"
          data={auditLogs}
        />
      )}
    </div>
  );
}
