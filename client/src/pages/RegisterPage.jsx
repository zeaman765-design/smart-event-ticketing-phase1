import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";

export default function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState("ATTENDEE");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const user = await register({ fullName, email, password, role });
      if (user.role === "ORGANIZER") navigate("/organizer");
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
        <h1>Create an account</h1>
        <p className="muted" style={{ marginBottom: "18px" }}>
          Register as an attendee, event organizer, or gate staff member.
        </p>

        {error && <div className="alert alert-error">{error}</div>}

        <form onSubmit={handleSubmit} className="form-stack">
          <div className="field">
            <label htmlFor="register-fullName">Full Name</label>
            <input
              id="register-fullName"
              name="fullName"
              type="text"
              autoComplete="name"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Jane Doe"
            />
          </div>
          <div className="field">
            <label htmlFor="register-email">Email</label>
            <input
              id="register-email"
              name="email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="jane@example.com"
            />
          </div>
          <div className="field">
            <label htmlFor="register-password">Password (min 6 characters)</label>
            <input
              id="register-password"
              name="password"
              type="password"
              autoComplete="new-password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
            />
          </div>
          <div className="field">
            <label htmlFor="register-role">Account Role</label>
            <select id="register-role" name="role" value={role} onChange={(e) => setRole(e.target.value)}>
              <option value="ATTENDEE">Attendee (Buy tickets &amp; attend)</option>
              <option value="ORGANIZER">Organizer (Create &amp; manage events)</option>
              <option value="GATE_STAFF">Gate Staff (Scan QR tickets)</option>
            </select>
            {role === "ORGANIZER" && (
              <p className="muted" style={{ fontSize: "12px", marginTop: "6px" }}>
                Note: Organizer accounts require Admin approval before creating events.
              </p>
            )}
          </div>
          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting ? "Creating account..." : "Register"}
          </button>
        </form>

        <p className="muted" style={{ marginTop: "16px", textAlign: "center" }}>
          Already have an account? <Link to="/login" style={{ color: "var(--accent-dark)", fontWeight: 600 }}>Log in</Link>
        </p>
      </div>
    </section>
  );
}
