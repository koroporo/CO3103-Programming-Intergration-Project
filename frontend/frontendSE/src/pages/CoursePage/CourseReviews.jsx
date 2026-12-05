
import { useEffect, useState } from "react";
import ReviewCard from "../../components/CoursePage/ReviewCard";
import "./CourseReviews.css";

const API_URL = "http://localhost:3000";

export default function CourseReviews({ courseId, enrollmentStatus }) {
  const [reviews, setReviews] = useState([]);
  const [totalReviews, setTotalReviews] = useState(0);
  const [averageRating, setAverageRating] = useState(0);

  const [myReview, setMyReview] = useState(null);
  const [checkingMyReview, setCheckingMyReview] = useState(false);

  const [rating, setRating] = useState(5);
  const [difficulty, setDifficulty] = useState("appropriate");
  const [comment, setComment] = useState("");

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  const canReview = ["active", "completed"].includes(enrollmentStatus);

  // 1. Fetch all public course reviews
  useEffect(() => {
    let cancelled = false;

    async function fetchReviews() {
      setLoading(true);
      setError("");

      try {
        const response = await fetch(
          `${API_URL}/courses/${courseId}/reviews`
        );

        const result = await response.json();

        if (!response.ok) {
          throw new Error(result.message || "Could not load reviews.");
        }

        if (!cancelled) {
          setReviews(result.reviews || []);
          setTotalReviews(result.total_reviews || 0);
          setAverageRating(Number(result.average_rating) || 0);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err.message || "Could not load reviews.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    if (courseId) {
      fetchReviews();
    }

    return () => {
      cancelled = true;
    };
  }, [courseId]);

  // 2. Check whether the current learner has already reviewed
  useEffect(() => {
    let cancelled = false;

    async function fetchMyReview() {
      setCheckingMyReview(true);

      try {
        const response = await fetch(
          `${API_URL}/courses/${courseId}/reviews/me`,
          {
            credentials: "include",
          }
        );

        const result = await response.json();

        if (!response.ok) {
          throw new Error(
            result.message || "Could not check your review status."
          );
        }

        if (!cancelled) {
          setMyReview(result.my_review || null);
        }
      } catch (err) {
        if (!cancelled) {
          console.error("Error checking review status:", err);
        }
      } finally {
        if (!cancelled) {
          setCheckingMyReview(false);
        }
      }
    }

    if (courseId && canReview) {
      setMyReview(null);
      fetchMyReview();
    } else {
      setMyReview(null);
      setCheckingMyReview(false);
    }

    return () => {
      cancelled = true;
    };
  }, [courseId, canReview]);

  // 3. Submit a review
  async function handleSubmitReview(e) {
    e.preventDefault();

    setSubmitting(true);
    setError("");
    setSuccess(false);

    try {
      const response = await fetch(
        `${API_URL}/courses/${courseId}/reviews`,
        {
          method: "POST",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            rating: Number(rating),
            perceived_difficulty: difficulty,
            comment,
          }),
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Could not submit review.");
      }

      const newReview = result.review;

      // Update current learner's review status
      setMyReview(newReview);

      // Update public review list
      setReviews((prev) => [newReview, ...prev]);
      setTotalReviews((prev) => prev + 1);

      // Recalculate average rating
      setAverageRating((prev) => {
        const newTotal = totalReviews + 1;

        return Number(
          (
            (prev * totalReviews + Number(newReview.rating)) /
            newTotal
          ).toFixed(1)
        );
      });

      setComment("");
      setSuccess(true);
    } catch (err) {
      setError(err.message || "Could not submit review.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="course-reviews">
      <div className="course-reviews__summary">
        <h3>Course Reviews</h3>
        <p>
          {averageRating.toFixed(1)} / 5 · {totalReviews} reviews
        </p>
      </div>

      {/* Check whether the learner has already reviewed */}
      {checkingMyReview && canReview && (
        <p>Checking your review status...</p>
      )}

      {/* Already reviewed announcement */}
      {myReview && (
        <p className="course-reviews__success">
          You have already reviewed this course.
        </p>
      )}

      {/* Successfully submitted announcement */}
      {success && !myReview && (
        <p className="course-reviews__success">
          Your review has been submitted successfully!
        </p>
      )}

      {/* Review form */}
      {canReview && !checkingMyReview && !myReview && !success && (
        <form
          className="course-review-form"
          onSubmit={handleSubmitReview}
        >
          <h4>Share your experience</h4>

          <label>
            Your rating
            <select
              value={rating}
              onChange={(e) => setRating(Number(e.target.value))}
            >
              {[5, 4, 3, 2, 1].map((value) => (
                <option key={value} value={value}>
                  {value} / 5 stars
                </option>
              ))}
            </select>
          </label>

          <label>
            Course difficulty
            <select
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value)}
            >
              <option value="too_easy">Too easy</option>
              <option value="appropriate">Appropriate</option>
              <option value="too_hard">Too hard</option>
            </select>
          </label>

          <label>
            Your comment
            <textarea
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Share your thoughts about this course..."
              maxLength={2000}
            />
          </label>

          <button type="submit" disabled={submitting}>
            {submitting ? "Submitting..." : "Submit Review"}
          </button>
        </form>
      )}

      {error && (
        <p className="course-reviews__error">{error}</p>
      )}

      {/* Public review list */}
      {loading ? (
        <p>Loading reviews...</p>
      ) : reviews.length === 0 ? (
        <p>No reviews yet.</p>
      ) : (
        reviews.map((review) => (
          <ReviewCard
            key={review.id}
            reviewer={review.reviewer}
            rating={review.rating}
            comment={review.comment}
            time={review.time}
          />
        ))
      )}
    </div>
  );
}
