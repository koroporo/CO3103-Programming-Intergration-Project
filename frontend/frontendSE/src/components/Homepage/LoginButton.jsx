import { useLocation, useNavigate } from 'react-router-dom';
import './LoginButton.css';

export default function LoginButton() {
  const navigate = useNavigate();
  const location = useLocation();
  const returnTo = `${location.pathname}${location.search}${location.hash}`;

  return (
    <button
      className="login-button"
      type="button"
      onClick={() => navigate('/login-page', { state: { from: returnTo } })}
    >
      Log In
    </button>
  );
}