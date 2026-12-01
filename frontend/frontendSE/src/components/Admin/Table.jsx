import { useState } from 'react';
import './Table.css';

import ApproveButton from './ActionButtons/ApproveButton';
import EditButton from './ActionButtons/EditButton';
import RemoveButton from './ActionButtons/RemoveButton';
import RowDetailModal from './RowDetailModal';

export default function Table({
  tableName,
  data = [],
  onReview,
}) {
  const [searchTerm, setSearchTerm] = useState('');
  const [searchField, setSearchField] = useState('all');
  const [currentPage, setCurrentPage] = useState(1);
  const [selectedRow, setSelectedRow] = useState(null);

  const rowsPerPage = 10;

  // --------------------------------------------------
  // Helpers
  // --------------------------------------------------

  const formatHeader = (header) => {
    return header
      .replace(/_/g, ' ')
      .replace(/\b\w/g, (char) => char.toUpperCase());
  };

  const formatDate = (value) => {
    if (!value) return '-';

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      return value;
    }

    return date.toLocaleString();
  };

  const renderBadge = (value) => {
    if (!value) return '-';

    const normalizedValue = String(value).toLowerCase();

    let badgeClass = '';

    if (
      normalizedValue === 'approved' ||
      normalizedValue === 'active' ||
      normalizedValue === 'accept'
    ) {
      badgeClass = 'badge-success';
    } else if (
      normalizedValue === 'pending'
    ) {
      badgeClass = 'badge-warning';
    } else if (
      normalizedValue === 'rejected' ||
      normalizedValue === 'inactive' ||
      normalizedValue === 'reject'
    ) {
      badgeClass = 'badge-danger';
    } else if (
      normalizedValue === 'admin' ||
      normalizedValue === 'instructor' ||
      normalizedValue === 'learner'
    ) {
      badgeClass = 'badge-info';
    }

    return (
      <span className={`table-badge ${badgeClass}`}>
        {value}
      </span>
    );
  };

  const renderCell = (header, value) => {
    if (value === null || value === undefined || value === '') {
      return '-';
    }

    // Status / role
    if (
      header.toLowerCase().includes('status') ||
      header.toLowerCase().includes('role')
    ) {
      return renderBadge(value);
    }

    // Dates
    if (
      header.toLowerCase().includes('at') ||
      header.toLowerCase().includes('date')
    ) {
      return formatDate(value);
    }

    // Arrays
    if (Array.isArray(value)) {
      return value.join(', ');
    }

    // Objects
    if (typeof value === 'object') {
      return JSON.stringify(value);
    }

    // Long text
    return String(value);
  };

  // --------------------------------------------------
  // Headers
  // --------------------------------------------------

  const headers =
    data.length > 0
      ? Object.keys(data[0])
      : [];

  // --------------------------------------------------
  // Search
  // --------------------------------------------------

  const filteredData = data.filter((item) => {
    if (!searchTerm.trim()) {
      return true;
    }

    const search = searchTerm.toLowerCase();

    if (searchField === 'all') {
      return headers.some((header) => {
        const value = item[header];

        if (
          value === null ||
          value === undefined
        ) {
          return false;
        }

        return String(value)
          .toLowerCase()
          .includes(search);
      });
    }

    const value = item[searchField];

    if (
      value === null ||
      value === undefined
    ) {
      return false;
    }

    return String(value)
      .toLowerCase()
      .includes(search);
  });

  // --------------------------------------------------
  // Pagination
  // --------------------------------------------------

  const totalPages = Math.ceil(
    filteredData.length / rowsPerPage
  );

  const safeCurrentPage =
    currentPage > totalPages && totalPages > 0
      ? totalPages
      : currentPage;

  const startIndex =
    (safeCurrentPage - 1) * rowsPerPage;

  const currentData = filteredData.slice(
    startIndex,
    startIndex + rowsPerPage
  );

  const handleSearchChange = (value) => {
    setSearchTerm(value);
    setCurrentPage(1);
  };

  // --------------------------------------------------
  // Actions
  // --------------------------------------------------

  const renderActions = (element) => {
    const isPending =
      String(element.status || '').toLowerCase() ===
      'pending';

    // -----------------------------------------------
    // Instructor Applications
    // -----------------------------------------------
    //
    // Only pending applications can be reviewed.
    // Approved/rejected applications have no actions.
    //
    if (tableName === 'Instructor Applications') {
      if (!isPending) {
        return null;
      }

      return (
        <div className="table-actions">
          <ApproveButton
            onClick={() =>
              onReview?.(element.id, 'accept')
            }
          />

          <button
            type="button"
            className="table-btn table-btn--reject"
            onClick={() =>
              onReview?.(element.id, 'reject')
            }
          >
            Reject
          </button>
        </div>
      );
    }

    // -----------------------------------------------
    // Reported Items
    // -----------------------------------------------
    //
    // Only pending reports can be reviewed.
    // Resolved/dismissed reports have no actions.
    //
    if (tableName === 'All Reported Items') {
      if (!isPending) {
        return null;
      }

      return (
        <div className="table-actions">
          <RemoveButton
            onClick={() => onReview?.(element.id)}
          >
            Review
          </RemoveButton>
        </div>
      );
    }
    // -----------------------------------------------
// Courses Moderation
// -----------------------------------------------

if (tableName === 'Courses Moderation') {
  const status = String(
    element.status || ''
  ).toLowerCase();

  if (status !== 'published' && status !== 'hidden') {
    return null;
  }

  return (
    <div className="table-actions">
      <button
        type="button"
        className={`table-btn ${
          status === 'published'
            ? 'table-btn--reject'
            : 'table-btn--approve'
        }`}
        onClick={() =>
          onReview?.(
            element.id,
            status === 'published'
              ? 'hidden'
              : 'published'
          )
        }
      >
        {status === 'published'
          ? 'Hide'
          : 'Unhide'}
      </button>
    </div>
  );
}

    // -----------------------------------------------
    // Other tables
    // -----------------------------------------------

    return (
      <div className="table-actions">
        {[
          'Registered Users',
        ].includes(tableName) && (
          <EditButton />
        )}

        {[
          'Registered Users',
        ].includes(tableName) && (
          <RemoveButton
            onClick={() => onReview?.(element.id)}
          >
            Review
          </RemoveButton>
        )}
      </div>
    );
  };

  // --------------------------------------------------
  // Render
  // --------------------------------------------------

  return (
    <div className="admin-table-container">

      {/* Header */}
      <div className="table-header">
        <h2>{tableName}</h2>

        <div className="table-controls">

          {/* Search field */}
          <select
            value={searchField}
            onChange={(e) => {
              setSearchField(e.target.value);
              setCurrentPage(1);
            }}
          >
            <option value="all">
              All fields
            </option>

            {headers.map((header) => (
              <option
                key={header}
                value={header}
              >
                {formatHeader(header)}
              </option>
            ))}
          </select>

          {/* Search */}
          <input
            type="text"
            placeholder="Search..."
            value={searchTerm}
            onChange={(e) =>
              handleSearchChange(
                e.target.value
              )
            }
          />
        </div>
      </div>

      {/* Table */}
      <div className="table-wrapper">
        <table className="admin-table">

          <thead>
            <tr>
              {headers.map((header) => (
                <th key={header}>
                  {formatHeader(header)}
                </th>
              ))}

              <th>Actions</th>
            </tr>
          </thead>

          <tbody>
            {currentData.length > 0 ? (
              currentData.map((element) => (
                <tr
                  key={element.id}
                  onClick={() =>
                    setSelectedRow(element)
                  }
                  className="clickable-row"
                >
                  {headers.map((header) => (
                    <td key={header}>
                      {renderCell(
                        header,
                        element[header]
                      )}
                    </td>
                  ))}

                  <td
                    onClick={(e) =>
                      e.stopPropagation()
                    }
                  >
                    {renderActions(element)}
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td
                  colSpan={
                    headers.length + 1
                  }
                  className="empty-table"
                >
                  No data found.
                </td>
              </tr>
            )}
          </tbody>

        </table>
      </div>

      {/* Pagination */}
      {totalPages > 0 && (
        <div className="pagination">

          <button
            type="button"
            disabled={safeCurrentPage === 1}
            onClick={() =>
              setCurrentPage(
                safeCurrentPage - 1
              )
            }
          >
            Previous
          </button>

          <span>
            Page {safeCurrentPage} of{' '}
            {totalPages}
          </span>

          <button
            type="button"
            disabled={
              safeCurrentPage ===
              totalPages
            }
            onClick={() =>
              setCurrentPage(
                safeCurrentPage + 1
              )
            }
          >
            Next
          </button>

        </div>
      )}

      {/* Row details */}
      {selectedRow && (
        <RowDetailModal
          row={selectedRow}
          onClose={() =>
            setSelectedRow(null)
          }
        />
      )}
    </div>
  );
}