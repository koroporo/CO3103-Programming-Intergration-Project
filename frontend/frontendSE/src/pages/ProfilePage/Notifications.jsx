import { useEffect, useState } from "react";
import "./Notifications.css";

export default function Notifications() {
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [activeFilter, setActiveFilter] = useState("All");

  // =========================
  // Fetch notifications
  // =========================
  useEffect(() => {
    const fetchNotifications = async () => {
      try {
        setLoading(true);
        setError("");

        const response = await fetch(
          "http://localhost:3000/notification/get",
          {
            method: "GET",
            credentials: "include",
          }
        );

        const data = await response.json();

        if (!response.ok) {
          throw new Error(
            data.message || "Failed to load notifications."
          );
        }

        setNotifications(data.notifications || []);
      } catch (err) {
        console.error("Fetch notifications error:", err);
        setError(err.message || "Failed to load notifications.");
      } finally {
        setLoading(false);
      }
    };

    fetchNotifications();
  }, []);

  // =========================
  // Mark ONE notification read
  // =========================
  const handleReadOne = async (id) => {
    const notification = notifications.find(
      (noti) => noti.id === id
    );

    // Already read
    if (!notification || notification.read_at !== null) {
      return;
    }

    try {
      const response = await fetch(
        `http://localhost:3000/notification/${id}/read`,
        {
          method: "PATCH",
          credentials: "include",
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.message || "Failed to mark notification as read."
        );
      }

      setNotifications((prev) =>
        prev.map((noti) =>
          noti.id === id
            ? {
                ...noti,
                read_at: data.notification.read_at,
              }
            : noti
        )
      );
    } catch (err) {
      console.error("Mark notification as read error:", err);
    }
  };

  // =========================
  // Mark ALL notifications read
  // =========================
  const handleMarkAllRead = async () => {
    const hasUnread = notifications.some(
      (noti) => noti.read_at === null
    );

    if (!hasUnread) {
      return;
    }

    try {
      const response = await fetch(
        "http://localhost:3000/notification/read-all",
        {
          method: "PATCH",
          credentials: "include",
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.message || "Failed to mark all notifications as read."
        );
      }

      // Update React state after DB update succeeds
      const now = new Date().toISOString();

      setNotifications((prev) =>
        prev.map((noti) => ({
          ...noti,
          read_at: noti.read_at || now,
        }))
      );
    } catch (err) {
      console.error("Mark all notifications as read error:", err);
    }
  };

  // =========================
  // Filter
  // =========================
  const filteredNotifications = notifications.filter((noti) => {
    if (activeFilter === "Unread") {
      return noti.read_at === null;
    }

    if (activeFilter === "Read") {
      return noti.read_at !== null;
    }

    return true;
  });

  // =========================
  // Icon
  // =========================
  const renderIcon = (type) => {
    switch (type) {
      case "result":
        return (
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <path d="M9 11l3 3L22 4" />
            <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
          </svg>
        );

      case "deadline":
      case "weekly_test":
        return (
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <circle cx="12" cy="12" r="9" />
            <polyline points="12 7 12 12 15 14" />
          </svg>
        );

      case "new_content":
        return (
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
            <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
          </svg>
        );

      case "moderation":
        return (
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
            <line x1="12" y1="8" x2="12" y2="12" />
            <line x1="12" y1="16" x2="12.01" y2="16" />
          </svg>
        );

      default:
        return (
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <circle cx="12" cy="12" r="9" />
            <line x1="12" y1="8" x2="12" y2="12" />
            <line x1="12" y1="16" x2="12.01" y2="16" />
          </svg>
        );
    }
  };

  // =========================
  // Icon background
  // =========================
  const getIconStyle = (type) => {
    switch (type) {
      case "result":
        return {
          color: "#a855f7",
          backgroundColor: "#f3e8ff",
        };

      case "deadline":
      case "weekly_test":
        return {
          color: "#f59e0b",
          backgroundColor: "#fef3c7",
        };

      case "new_content":
        return {
          color: "#3b82f6",
          backgroundColor: "#dbeafe",
        };

      case "moderation":
        return {
          color: "#ef4444",
          backgroundColor: "#fee2e2",
        };

      default:
        return {
          color: "#64748b",
          backgroundColor: "#f1f5f9",
        };
    }
  };

  // =========================
  // Loading
  // =========================
  if (loading) {
    return (
      <div className="noti-page-wrapper">
        <div className="noti-container">
          <div className="noti-header-section">
            <div className="noti-header-left">
              <h1>Notifications</h1>
              <p>Stay updated with your latest activities.</p>
            </div>
          </div>

          <div className="empty-noti-state">
            Loading notifications...
          </div>
        </div>
      </div>
    );
  }

  // =========================
  // Error
  // =========================
  if (error) {
    return (
      <div className="noti-page-wrapper">
        <div className="noti-container">
          <div className="noti-header-section">
            <div className="noti-header-left">
              <h1>Notifications</h1>
              <p>Stay updated with your latest activities.</p>
            </div>
          </div>

          <div className="empty-noti-state">
            {error}
          </div>
        </div>
      </div>
    );
  }

  // =========================
  // Main UI
  // =========================
  return (
    <div className="noti-page-wrapper">
      <div className="noti-container">

        {/* Header */}
        <div className="noti-header-section">
          <div className="noti-header-left">
            <h1>Notifications</h1>
            <p>
              Stay updated with your latest activities.
            </p>
          </div>

          <button
            className="mark-all-btn"
            onClick={handleMarkAllRead}
          >
            Mark all as read
          </button>
        </div>

        {/* Filters */}
        <div className="noti-filters">
          {["All", "Unread", "Read"].map((tab) => (
            <button
              key={tab}
              className={`filter-tab-btn ${
                activeFilter === tab ? "active" : ""
              }`}
              onClick={() => setActiveFilter(tab)}
            >
              {tab}
            </button>
          ))}
        </div>

        {/* Notification list */}
        <div className="noti-list">
          {filteredNotifications.length === 0 ? (
            <div className="empty-noti-state">
              {activeFilter === "Unread"
                ? "No unread notifications."
                : activeFilter === "Read"
                ? "No read notifications."
                : "No notifications yet."}
            </div>
          ) : (
            filteredNotifications.map((noti) => {
              const isUnread = noti.read_at === null;
              const iconStyle = getIconStyle(
                noti.notification_type
              );

              return (
                <div
                  key={noti.id}
                  className={`noti-card ${
                    isUnread ? "unread" : "read"
                  }`}
                  onClick={() => handleReadOne(noti.id)}
                >
                  {/* Icon */}
                  <div
                    className="noti-icon"
                    style={{
                      color: iconStyle.color,
                      backgroundColor: iconStyle.backgroundColor,
                    }}
                  >
                    {renderIcon(noti.notification_type)}
                  </div>

                  {/* Content */}
                  <div className="noti-content">
                    <p className="noti-text-desc">
                      <strong>{noti.title}</strong>
                      <br />
                      {noti.body}
                    </p>

                    <span className="noti-time">
                      {new Date(
                        noti.created_at
                      ).toLocaleString()}
                    </span>
                  </div>

                  {/* Unread dot */}
                  {isUnread && (
                    <div className="unread-indicator"></div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
