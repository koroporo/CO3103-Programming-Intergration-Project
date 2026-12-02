
import { useAuth } from "../../hooks/Authentication/useAuth";
import { Link, useNavigate } from "react-router-dom";
import LoginButton from "./LoginButton";
import ProfileButton from "../Profile/ProfileButton";
import NotificationBell from "./NotificationBell";
import SearchBar from "./SearchBar";
import "./Header.css";

function NotificationIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
      <path d="M13.73 21a2 2 0 0 1-3.46 0" />
    </svg>
  );
}

function AddIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

function StudioIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <rect x="3" y="3" width="7" height="7" rx="1" />
      <rect x="14" y="3" width="7" height="7" rx="1" />
      <rect x="3" y="14" width="7" height="7" rx="1" />
      <rect x="14" y="14" width="7" height="7" rx="1" />
    </svg>
  );
}

export default function Header({ variant = "learner" }) {
  const { isLoggedIn, isAuthLoading, user } = useAuth();
  const navigate = useNavigate();
  const isInstructor = variant === "instructor";
  const isAdmin = variant === "admin";
  const canAccessInstructorStudio = user?.role === "instructor";

  return (
    <header className={`site-header site-header--${variant}`}>
      <div className="site-header__identity">
        <Link
          to={isInstructor ? "/instructor-studio" : isAdmin ? "/admin-board" : "/"}
          className="site-header__brand"
          aria-label="IELTS Trainer home"
        >
          ieltstrainer
        </Link>
        {isAdmin && <span className="site-header__tag">Admin Portal</span>}
      </div>

      {!isAdmin && <SearchBar />}

      <div className="site-header__actions">
        {(isInstructor) && (
          <Link className="site-header__studio-link" to="/instructor-studio">
            <StudioIcon />
            Instructor Studio
          </Link>
        )}
        {isInstructor && (
          <button
            className="site-header__new-course"
            type="button"
            onClick={() => navigate("/general-Info")}
          >
            <AddIcon />
            New Course
          </button>
        )}
        {(isInstructor || isAdmin) && (
          <button
            className="site-header__icon-button"
            type="button"
            aria-label="Notifications"
            onClick={() => navigate("/notifications")}
          >
            <NotificationIcon />
          </button>
        )}
        {isAuthLoading ? null : isLoggedIn ? <ProfileButton /> : <LoginButton />}
      </div>
    </header>
  );
}
