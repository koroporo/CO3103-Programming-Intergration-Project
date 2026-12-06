import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { logout } from "../../services/authServices/logout";
import { useAuth } from "../../hooks/Authentication/useAuth";
import myAvatar from "../../assets/avt.jpg";
import "./ProfileButton.css";

export default function ProfileButton() {
  const [isOpen, setIsOpen] = useState(false);
  const { user, logoutUser } = useAuth();
  const navigate = useNavigate();
  const profileRef = useRef(null);
  const triggerRef = useRef(null);

  const name = user?.full_name || "User";
  const role = user?.role || "Unknown";

  useEffect(() => {
    if (!isOpen) return undefined;

    function handlePointerDown(event) {
      if (!profileRef.current?.contains(event.target)) setIsOpen(false);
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

  function handleMyAccount() {
    setIsOpen(false);
    navigate("/my-account");
  }

  function handleHistory() {
    setIsOpen(false);
    navigate("/history");
  }

  function handleNotifications() {
    setIsOpen(false);
    navigate("/notifications");
  }

  function handleAdmin() {
    setIsOpen(false);
    navigate("/admin-board");
  }

  function applyInstructor() {
    setIsOpen(false);
    navigate("/apply-instructor");
  }
  function handleMyCourses() {
    setIsOpen(false);
    navigate("/my-courses");
  }

  async function handleLogout() {
    try {
      await logout();
      logoutUser();
      setIsOpen(false);
      navigate("/");
    } catch (error) {
      console.error("Logout error:", error);
    }
  }
  // Avoid rendering the profile menu for an unauthenticated user.
  if (!user) {
    return null;
  }

  return (
    <div className="profile-container" ref={profileRef}>
      <button
        ref={triggerRef}
        className="profile-button-trigger"
        onClick={() => setIsOpen((previous) => !previous)}
        aria-expanded={isOpen}
        aria-controls="profile-menu"
        aria-label={`Profile menu for ${name}, role ${role}`}
        type="button"
      >
        <img
          src={myAvatar}
          alt="User Avatar"
          className="profile-avatar"
        />
      </button>

      {isOpen && (
        <>
          <button
            className="profile-menu-backdrop"
            type="button"
            onClick={() => setIsOpen(false)}
            aria-label="Close account menu"
            tabIndex={-1}
          />
          <div
            className="profile-menu"
            id="profile-menu"
            role="region"
            aria-label="Account options"
          >
            <div className="profile-info">
              <strong>{name}</strong>
              <span className="profile-meta">{role}</span>
            </div>

            <nav className="menu-links" aria-label="Account navigation">
              <span className="menu-group-label">Your account</span>
              <button onClick={handleMyAccount} type="button">My Account</button>
              {role === "learner" && (
                <>
                  <button onClick={handleMyCourses} type="button">My courses</button>
                  <button onClick={handleHistory} type="button">Learning history</button>
                </>
              )}
              <button onClick={handleNotifications} type="button">Notifications</button>

              {role === "learner" && (
                <>
                  <span className="menu-group-label">More</span>
                  <button onClick={applyInstructor} type="button">Apply as instructor</button>
                </>
              )}

              {role === "admin" && (
                <button onClick={handleAdmin} type="button">Admin dashboard</button>
              )}

              {role === "instructor" && (
                <button
                  onClick={() => {
                    setIsOpen(false);
                    navigate("/instructor-studio");
                  }}
                  type="button"
                >
                  Instructor Studio
                </button>
              )}
            </nav>

            <div className="profile-menu__account-actions">
              <button className="logout-btn" onClick={handleLogout} type="button">
             Sign out
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
