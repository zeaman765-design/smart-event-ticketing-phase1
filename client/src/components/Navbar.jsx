import { Link, NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";

export default function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  function handleLogout() {
    logout();
    navigate("/");
  }

  return (
    <header className="navbar">
      <div className="nav-left">
        <Link className="brand" to="/">
          <span className="brand-mark">E</span>
          <span>evently</span>
        </Link>

        <nav className="nav-links">
          <NavLink to="/" end className={({ isActive }) => (isActive ? "nav-link active" : "nav-link")}>
            Events
          </NavLink>
          {user && (
            <NavLink to="/my-tickets" className={({ isActive }) => (isActive ? "nav-link active" : "nav-link")}>
              My Tickets
            </NavLink>
          )}
          {user?.role === "ORGANIZER" && (
            <NavLink to="/organizer" className={({ isActive }) => (isActive ? "nav-link active" : "nav-link")}>
              Organizer
            </NavLink>
          )}
          {user?.role === "GATE_STAFF" && (
            <NavLink to="/gate" className={({ isActive }) => (isActive ? "nav-link active" : "nav-link")}>
              Gate Scanner
            </NavLink>
          )}
          {user?.role === "ADMIN" && (
            <NavLink to="/admin" className={({ isActive }) => (isActive ? "nav-link active" : "nav-link")}>
              Admin
            </NavLink>
          )}
        </nav>
      </div>

      <div className="nav-right">
        {user ? (
          <>
            <span className="user-chip">
              {user.fullName} <span className="role-badge">{user.role.replace("_", " ")}</span>
            </span>
            <button type="button" className="btn btn-outline btn-sm" onClick={handleLogout}>
              Log out
            </button>
          </>
        ) : (
          <>
            <Link to="/login" className="btn btn-outline btn-sm">
              Log in
            </Link>
            <Link to="/register" className="btn btn-primary btn-sm">
              Register
            </Link>
          </>
        )}
      </div>
    </header>
  );
}
