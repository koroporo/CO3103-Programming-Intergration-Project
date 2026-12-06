import { useEffect, useRef, useState } from "react";
import { useAuth } from "../../hooks/Authentication/useAuth";
import { forumRequest } from "../../services/discussionService";
import NotificationCenter from "../Notifications/NotificationCenter";
import SvgIcon from "../../components/Common/SvgIcon";
import "./NotificationBell.css";

export default function NotificationBell() {
  const { user } = useAuth();
  const [countSnapshot, setCountSnapshot] = useState({
    userId: null,
    count: 0,
    ready: false,
  });
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef(null);
  const triggerRef = useRef(null);
  const userId = user?.id;

  useEffect(() => {
    if (userId == null) return undefined;

    const controller = new AbortController();

    async function refresh() {
      try {
        const result = await forumRequest("/notification/get?limit=1", {
          signal: controller.signal,
        });
        if (!controller.signal.aborted) {
          setCountSnapshot({
            userId,
            count: Number(result.unread_count) || 0,
            ready: true,
          });
        }
      } catch {
        // Keep the notification control usable if its background refresh fails.
        if (!controller.signal.aborted) {
          setCountSnapshot((previous) => ({
            userId,
            count: previous.userId === userId ? previous.count : 0,
            ready: true,
          }));
        }
      }
    }

    refresh();
    const timer = window.setInterval(refresh, 30000);
    window.addEventListener("notifications-changed", refresh);

    return () => {
      controller.abort();
      window.clearInterval(timer);
      window.removeEventListener("notifications-changed", refresh);
    };
  }, [userId]);

  useEffect(() => {
    if (!isOpen) return undefined;

    function handlePointerDown(event) {
      if (!containerRef.current?.contains(event.target)) {
        setIsOpen(false);
      }
    }

    function handleKeyDown(event) {
      if (event.key === "Escape") {
        setIsOpen(false);
        triggerRef.current?.focus();
      }
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  if (!user) return null;

  const hasCountSnapshot = countSnapshot.userId === userId;
  const count = hasCountSnapshot ? countSnapshot.count : 0;
  const isCountReady = userId == null || (hasCountSnapshot && countSnapshot.ready);
  const unread = count > 0;
  const countLabel = count > 99 ? "99+" : count;
  const accessibleLabel = !isCountReady
    ? "Notifications, checking for updates"
    : unread
      ? `Notifications, ${count} unread`
      : "Notifications, no new updates";

  function closePopover() {
    setIsOpen(false);
    triggerRef.current?.focus();
  }

  return (
    <div className="notification-bell-container" ref={containerRef}>
      <button
        ref={triggerRef}
        className={`notification-bell-btn${unread ? " notification-bell-btn--unread" : ""}${isOpen ? " notification-bell-btn--open" : ""}${!isCountReady ? " notification-bell-btn--loading" : ""}`}
        type="button"
        aria-label={accessibleLabel}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        aria-controls="notifications-popover"
        onClick={() => setIsOpen((open) => !open)}
      >
        <SvgIcon name="bell" size={24} />
        {unread && (
          <span className="notification-bell-count" aria-hidden="true">
            {countLabel}
          </span>
        )}
      </button>

      {isOpen && (
        <>
          <button
            className="notification-popover-backdrop"
            type="button"
            aria-label="Close notifications"
            tabIndex={-1}
            onClick={closePopover}
          />
          <div
            className="notification-popover"
            id="notifications-popover"
            role="dialog"
            aria-label="Notifications"
          >
            <NotificationCenter
              compact
              onClose={closePopover}
              onNavigate={closePopover}
            />
          </div>
        </>
      )}
    </div>
  );
}
