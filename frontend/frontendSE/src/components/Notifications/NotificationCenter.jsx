import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  forumRequest,
  notificationLink,
  notificationsChanged,
} from "../../services/discussionService";
import "./NotificationCenter.css";

const filters = ["All", "Unread", "Read"];

function NotificationIcon({ type }) {
  switch (type) {
    case "result":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="m8 12 3 3 9-9" />
          <path d="M20 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
        </svg>
      );
    case "deadline":
    case "weekly_test":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7v5l3 2" />
        </svg>
      );
    case "new_content":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M5 4.5A2.5 2.5 0 0 1 7.5 2H20v20H7.5A2.5 2.5 0 0 1 5 19.5z" />
          <path d="M5 18a2 2 0 0 1 2-2h13M9 7h7M9 11h7" />
        </svg>
      );
    case "moderation":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
          <path d="M12 8v4m0 4h.01" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <circle cx="12" cy="12" r="9" />
          <path d="M12 11v5m0-8h.01" />
        </svg>
      );
  }
}

function formatDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Date unavailable";

  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

function NotificationRow({ notification, onOpen, onNavigate, pending }) {
  const isUnread = notification.read_at === null;
  const destination = notificationLink(notification);
  const content = (
    <>
      <span className={`noti-icon noti-icon--${notification.notification_type || "default"}`}>
        <NotificationIcon type={notification.notification_type} />
      </span>
      <span className="noti-content">
        <span className="noti-title-row">
          <strong className="noti-title">{notification.title}</strong>
          {isUnread && (
            <span className="noti-unread-label">Unread</span>
          )}
        </span>
        <span className="noti-body">{notification.body}</span>
        <time className="noti-time" dateTime={notification.created_at}>
          {formatDate(notification.created_at)}
        </time>
      </span>
      {isUnread && (
        <span className="noti-unread-dot" aria-hidden="true" />
      )}
      {destination && (
        <svg
          className="noti-chevron"
          viewBox="0 0 20 20"
          fill="none"
          aria-hidden="true"
        >
          <path d="m7.5 4.5 5.5 5.5-5.5 5.5" />
        </svg>
      )}
    </>
  );

  if (destination) {
    return (
      <Link
        className={`noti-card${isUnread ? " noti-card--unread" : ""}${pending ? " noti-card--pending" : ""}`}
        to={destination}
        aria-busy={pending}
        onClick={() => {
          onOpen(notification.id);
          onNavigate?.();
        }}
      >
        {content}
      </Link>
    );
  }

  return (
    <button
      className={`noti-card${isUnread ? " noti-card--unread" : ""}${pending ? " noti-card--pending" : ""}`}
      type="button"
      aria-busy={pending}
      onClick={() => onOpen(notification.id)}
      aria-label={`${notification.title}. ${notification.body}. ${isUnread ? "Unread." : "Read."} ${formatDate(notification.created_at)}`}
    >
      {content}
    </button>
  );
}

function NotificationSkeleton() {
  return (
    <div className="noti-list" role="status" aria-label="Loading notifications">
      {Array.from({ length: 4 }, (_, index) => (
        <div className="noti-skeleton" key={index}>
          <span className="noti-skeleton__icon" />
          <span className="noti-skeleton__copy">
            <span />
            <span />
            <span />
          </span>
        </div>
      ))}
    </div>
  );
}

export default function NotificationCenter({
  compact = false,
  onNavigate,
  onClose,
}) {
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [activeFilter, setActiveFilter] = useState("All");
  const [isMarkingAll, setIsMarkingAll] = useState(false);
  const [pendingIds, setPendingIds] = useState(() => new Set());
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    async function loadNotifications() {
      setLoading(true);
      setError("");

      try {
        const result = await forumRequest("/notification/get", {
          signal: controller.signal,
        });

        if (!controller.signal.aborted) {
          setNotifications(
            Array.isArray(result.notifications) ? result.notifications : []
          );
        }
      } catch (requestError) {
        if (!controller.signal.aborted) {
          setError(requestError.message || "Unable to load notifications.");
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    loadNotifications();
    return () => controller.abort();
  }, [retryCount]);

  async function handleReadOne(id) {
    const notification = notifications.find(
      (item) => String(item.id) === String(id)
    );
    if (!notification || notification.read_at !== null) return;

    setActionError("");
    setPendingIds((previous) => new Set(previous).add(id));

    try {
      const result = await forumRequest(`/notification/${id}/read`, {
        method: "PATCH",
      });
      const readAt = result?.notification?.read_at || new Date().toISOString();

      setNotifications((previous) =>
        previous.map((item) =>
          String(item.id) === String(id)
            ? { ...item, read_at: readAt }
            : item
        )
      );
      notificationsChanged();
    } catch (requestError) {
      setActionError(
        requestError.message || "Unable to mark this notification as read."
      );
    } finally {
      setPendingIds((previous) => {
        const next = new Set(previous);
        next.delete(id);
        return next;
      });
    }
  }

  async function handleMarkAllRead() {
    const hasUnread = notifications.some((item) => item.read_at === null);
    if (!hasUnread || isMarkingAll) return;

    setActionError("");
    setIsMarkingAll(true);

    try {
      await forumRequest("/notification/read-all", { method: "PATCH" });
      const readAt = new Date().toISOString();

      setNotifications((previous) =>
        previous.map((item) => ({
          ...item,
          read_at: item.read_at || readAt,
        }))
      );
      notificationsChanged();
    } catch (requestError) {
      setActionError(
        requestError.message || "Unable to mark all notifications as read."
      );
    } finally {
      setIsMarkingAll(false);
    }
  }

  const unreadCount = notifications.filter(
    (item) => item.read_at === null
  ).length;
  const readCount = notifications.length - unreadCount;
  const counts = {
    All: notifications.length,
    Unread: unreadCount,
    Read: readCount,
  };
  const filteredNotifications = notifications.filter((notification) => {
    if (activeFilter === "Unread") return notification.read_at === null;
    if (activeFilter === "Read") return notification.read_at !== null;
    return true;
  });
  const titleId = compact ? "noti-popover-title" : "noti-page-title";
  const PageContainer = compact ? "div" : "main";

  return (
    <PageContainer className={`noti-page-wrapper${compact ? " noti-page-wrapper--popover" : ""}`}>
      <section
        className={`noti-container${compact ? " noti-container--popover" : ""}`}
        aria-labelledby={titleId}
      >
        <header className="noti-header-section">
          <div className="noti-header-copy">
            {!compact && <p className="noti-eyebrow">Updates</p>}
            <h1 id={titleId}>Notifications</h1>
            {!compact && (
              <p className="noti-subtitle">
                Stay up to date with activity from your courses.
              </p>
            )}
          </div>
          <div className="noti-header-actions">
            <button
              className="mark-all-btn"
              type="button"
              onClick={handleMarkAllRead}
              disabled={unreadCount === 0 || isMarkingAll || loading || Boolean(error)}
            >
              <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
                <path d="m4 10 4 4 8-8" />
              </svg>
              {isMarkingAll ? "Marking as read…" : "Mark all as read"}
            </button>
            {compact && (
              <button
                className="noti-close-btn"
                type="button"
                aria-label="Close notifications"
                onClick={onClose}
              >
                ×
              </button>
            )}
          </div>
        </header>

        <div className="noti-toolbar">
          <div className="noti-filters" role="group" aria-label="Filter notifications">
            {filters.map((filter) => (
              <button
                key={filter}
                className={`filter-tab-btn${activeFilter === filter ? " active" : ""}`}
                type="button"
                aria-pressed={activeFilter === filter}
                onClick={() => setActiveFilter(filter)}
              >
                {filter}
                <span>{counts[filter]}</span>
              </button>
            ))}
          </div>
          {unreadCount > 0 && (
            <span className="noti-unread-summary">
              {unreadCount} unread
            </span>
          )}
        </div>

        {actionError && (
          <div className="noti-alert" role="alert">
            <span>{actionError}</span>
            <button
              type="button"
              aria-label="Dismiss error"
              onClick={() => setActionError("")}
            >
              ×
            </button>
          </div>
        )}

        {loading ? (
          <NotificationSkeleton />
        ) : error ? (
          <div className="noti-state noti-state--error" role="alert">
            <span className="noti-state__icon" aria-hidden="true">!</span>
            <h2>Couldn’t load notifications</h2>
            <p>{error}</p>
            <button
              type="button"
              onClick={() => setRetryCount((count) => count + 1)}
            >
              Try again
            </button>
          </div>
        ) : filteredNotifications.length === 0 ? (
          <div className="noti-state">
            <span className="noti-state__icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none">
                <path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9ZM10 21h4" />
              </svg>
            </span>
            <h2>
              {activeFilter === "Unread"
                ? "You’re all caught up"
                : activeFilter === "Read"
                  ? "No read notifications"
                  : "No notifications yet"}
            </h2>
            <p>
              {activeFilter === "Unread"
                ? "There are no unread updates right now."
                : "Course updates and activity will appear here."}
            </p>
          </div>
        ) : (
          <div className="noti-list" aria-live="polite">
            {filteredNotifications.map((notification) => (
              <NotificationRow
                key={notification.id}
                notification={notification}
                onOpen={handleReadOne}
                onNavigate={onNavigate}
                pending={pendingIds.has(notification.id)}
              />
            ))}
          </div>
        )}
      </section>
    </PageContainer>
  );
}
