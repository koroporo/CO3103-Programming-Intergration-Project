import './InstructorRequest.css';
import { useEffect, useState } from 'react';
import Table from '../../components/Admin/Table';

export default function InstructorRequest() {
  const [status, setStatus] = useState('pending');
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Review modal
  const [reviewModal, setReviewModal] = useState({
    open: false,
    applicationId: null,
    decision: null,
  });

  const [reviewNote, setReviewNote] = useState('');

  const API_URL = 'http://localhost:3000/role-applications';

  const fetchApplications = async () => {
    try {
      setLoading(true);
      setError('');

      const response = await fetch(
        `${API_URL}?status=${status}`,
        {
          method: 'GET',
          credentials: 'include',
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.message || 'Failed to fetch instructor applications'
        );
      }

      setRequests(data.applications || []);
    } catch (error) {
      console.error('Error fetching instructor applications:', error);
      setError(error.message);
      setRequests([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchApplications();
  }, [status]);

  /*
   * Open review modal.
   * decision = "accept" or "reject"
   */
  const openReviewModal = (applicationId, decision) => {
    setReviewNote('');

    setReviewModal({
      open: true,
      applicationId,
      decision,
    });
  };

  const closeReviewModal = () => {
    setReviewModal({
      open: false,
      applicationId: null,
      decision: null,
    });

    setReviewNote('');
  };

  /*
   * Submit accept/reject decision
   */
  const handleReviewSubmit = async () => {
    try {
      const { applicationId, decision } = reviewModal;

      const response = await fetch(
        `${API_URL}/${applicationId}`,
        {
          method: 'PATCH',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            decision: decision,
            review_note: reviewNote.trim() || null,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.message || 'Failed to review application'
        );
      }

      /*
       * If we are currently viewing pending applications,
       * the reviewed application is no longer pending.
       */
      setRequests((prev) =>
        prev.filter(
          (application) =>
            String(application.id) !== String(applicationId)
        )
      );

      closeReviewModal();

    } catch (error) {
      console.error('Error reviewing application:', error);
      alert(error.message);
    }
  };

  return (
    <div className="instructor-request">

      <div className="admin-page-header">
        <h1>Instructor Requests</h1>

        <p>
          Evaluate teacher applications, credentials, certificates,
          and approval requests.
        </p>
      </div>

      <div className="instructor-request__filter">
        <label htmlFor="application-status">
          Application status
        </label>

        <select
          id="application-status"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
        >
          <option value="pending">Pending</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
        </select>
      </div>

      {loading && (
        <p className="instructor-request__loading">
          Loading applications...
        </p>
      )}

      {error && (
        <p className="instructor-request__error">
          {error}
        </p>
      )}

      {!loading && !error && (
        <Table
          tableName="Instructor Applications"
          data={requests}
          onReview={openReviewModal}
        />
      )}

      {/* Review Modal */}
      {reviewModal.open && (
        <div className="review-modal-overlay">
          <div className="review-modal">

            <div className="review-modal__header">
              <h2>
                {reviewModal.decision === 'accept'
                  ? 'Accept Application'
                  : 'Reject Application'}
              </h2>

              <button
                type="button"
                className="review-modal__close"
                onClick={closeReviewModal}
              >
                ×
              </button>
            </div>

            <div className="review-modal__body">

              <label htmlFor="review-note">
                Review
              </label>

              <textarea
                id="review-note"
                value={reviewNote}
                onChange={(e) => setReviewNote(e.target.value)}
                placeholder="Write a review note (optional)..."
                rows={5}
              />

              <p className="review-modal__hint">
                This review note is optional.
              </p>

            </div>

            <div className="review-modal__actions">

              <button
                type="button"
                onClick={closeReviewModal}
              >
                Cancel
              </button>

              <button
                type="button"
                className={
                  reviewModal.decision === 'accept'
                    ? 'review-modal__confirm review-modal__confirm--accept'
                    : 'review-modal__confirm review-modal__confirm--reject'
                }
                onClick={handleReviewSubmit}
              >
                {reviewModal.decision === 'accept'
                  ? 'Accept'
                  : 'Reject'}
              </button>

            </div>

          </div>
        </div>
      )}

    </div>
  );
}