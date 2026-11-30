import './Audit.css';
import Table from '../../components/Admin/Table';

export default function Audit() {
  return (
    <div className="audit">
      <div className="admin-page-header">
        <h1>Audit Logs</h1>
        <p>Track operational activity and administrative actions.</p>
      </div>

      <Table
        tableName="Audit Activity Logs"
        data={[]}
      />
    </div>
  );
}