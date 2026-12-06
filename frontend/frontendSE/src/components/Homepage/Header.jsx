
import { useAuth } from "../../hooks/Authentication/useAuth";
import { Link, useNavigate } from "react-router-dom";
import LoginButton from "./LoginButton";
import ProfileButton from "../Profile/ProfileButton";
import NotificationBell from "./NotificationBell";
import SearchBar from "./SearchBar";
import "./Header.css";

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
  const isInstructor =
    variant === "instructor" ||
    (variant === "learner" && user?.role === "instructor");
  const isAdmin =
    variant === "admin" ||
    user?.role === "admin";
  const headerVariant = isInstructor
    ? "instructor"
    : isAdmin
      ? "admin"
      : variant;

  return (
    <header className={`site-header site-header--${headerVariant}`}>
      <div className="site-header__identity">
        <Link
          to="/"
          className="site-header__brand"
          aria-label="IELTS Trainer home"
        >
          ieltstrainer
        </Link>
        {variant === "admin" && (
          <span className="site-header__tag">Admin Portal</span>
        )}
      </div>

      <SearchBar />

      <div className="site-header__actions">
        {(isInstructor) && (
          <Link className="site-header__studio-link" to="/instructor-studio">
            <StudioIcon />
            Instructor Studio
          </Link>
        )}
        {isAdmin && (
          <Link className="site-header__studio-link" to="/admin-board">
            <StudioIcon />
            Admin Dashboard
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
        {isAuthLoading ? null : isLoggedIn ? (
          <>
            <NotificationBell />
            <ProfileButton />
          </>
        ) : (
          <LoginButton />
        )}
      </div>
    </header>
  );
}
