import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const user = await login(email, password);
      if (user.role === "ADMIN") navigate("/admin");
      else if (user.role === "ORGANIZER") navigate("/organizer");
      else if (user.role === "GATE_STAFF") navigate("/gate");
      else navigate("/");
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="auth-container">
      <div className="card">
        <h1>Log in</h1>
        <p className="muted" style={{ marginBottom: "18px" }}>
          Sign in to access your tickets, organizer dashboard, or gate scanner.
        </p>

        {error && <div className="alert alert-error">{error}</div>}

        <form onSubmit={handleSubmit} className="form-stack">
          <div className="field">
            <label htmlFor="login-email">Email</label>
            <input
              id="login-email"
              name="email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
            />
          </div>
          <div className="field">
            <label htmlFor="login-password">Password</label>
            <input
              id="login-password"
              name="password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
            />
          </div>
          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting ? "Signing in..." : "Log in"}
          </button>
        </form>

        <p className="muted" style={{ marginTop: "12px", textAlign: "center" }}>
          <Link to="/forgot-password" style={{ color: "var(--accent-dark)", fontWeight: 600 }}>
            Forgot password?
          </Link>
        </p>

        <p className="muted" style={{ marginTop: "10px", textAlign: "center" }}>
          Don&apos;t have an account? <Link to="/register" style={{ color: "var(--accent-dark)", fontWeight: 600 }}>Register</Link>
        </p>
      </div>
    </section>
  );
}
