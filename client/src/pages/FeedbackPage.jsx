import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { apiRequest } from "../api.js";
import { useAuth } from "../context/AuthContext.jsx";

export default function FeedbackPage() {
  const { ticketId } = useParams();
  const { token } = useAuth();
  const navigate = useNavigate();

  const [eventTitle, setEventTitle] = useState("");
  const [questions, setQuestions] = useState([]);
  const [answers, setAnswers] = useState({});
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    async function loadForm() {
      try {
        const data = await apiRequest(`/api/feedback/tickets/${ticketId}`, { token });
        setEventTitle(data.eventTitle);
        setQuestions(data.form.questions || []);
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    }
    loadForm();
  }, [ticketId, token]);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");

    for (const q of questions) {
      const val = String(answers[q.id] || "").trim();
      if (q.isRequired && !val) {
        setError(`Please answer required question: "${q.prompt}"`);
        return;
      }
      if (val && q.type === "RATING" && !/^[1-5]$/.test(val)) {
        setError(`Rating for "${q.prompt}" must be an integer between 1 and 5.`);
        return;
      }
    }

    setSubmitting(true);
    try {
      const payload = questions.map((q) => ({
        questionId: q.id,
        value: answers[q.id] || "",
      }));
      await apiRequest(`/api/feedback/tickets/${ticketId}`, {
        method: "POST",
        token,
        body: { answers: payload },
      });
      navigate("/my-tickets");
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) return <p className="muted" style={{ marginTop: "24px" }}>Loading feedback form...</p>;

  return (
    <section className="auth-container" style={{ maxWidth: "600px" }}>
      <Link to="/my-tickets" className="muted" style={{ display: "inline-block", marginBottom: "14px" }}>
        ← Back to My Tickets
      </Link>
      <div className="card">
        <h1>Event Feedback</h1>
        {eventTitle && <p className="muted" style={{ marginBottom: "18px" }}>{eventTitle}</p>}
        {error && (
          <div className="alert alert-error">
            {error}
            {error.includes("different account") && (
              <div style={{ marginTop: "8px" }}>
                <Link to="/login" style={{ textDecoration: "underline", fontWeight: 700 }}>
                  Switch account / Log in
                </Link>
              </div>
            )}
          </div>
        )}

        {questions.length > 0 && (
          <form onSubmit={handleSubmit} className="form-stack">
            {questions.map((q) => (
              <div key={q.id} className="field">
                <label>
                  {q.prompt} {q.isRequired && <span style={{ color: "#dc2626" }}>*</span>}
                </label>

                {q.type === "RATING" && (
                  <select
                    required={q.isRequired}
                    value={answers[q.id] || ""}
                    onChange={(e) => setAnswers((p) => ({ ...p, [q.id]: e.target.value }))}
                  >
                    <option value="">Select rating (1–5)</option>
                    <option value="5">5 — Excellent</option>
                    <option value="4">4 — Good</option>
                    <option value="3">3 — Average</option>
                    <option value="2">2 — Poor</option>
                    <option value="1">1 — Very Poor</option>
                  </select>
                )}

                {q.type === "MULTIPLE_CHOICE" && (
                  <select
                    required={q.isRequired}
                    value={answers[q.id] || ""}
                    onChange={(e) => setAnswers((p) => ({ ...p, [q.id]: e.target.value }))}
                  >
                    <option value="">Select an option</option>
                    {(q.options || []).map((opt) => (
                      <option key={opt} value={opt}>{opt}</option>
                    ))}
                  </select>
                )}

                {q.type === "COMMENT" && (
                  <textarea
                    rows={3}
                    required={q.isRequired}
                    value={answers[q.id] || ""}
                    onChange={(e) => setAnswers((p) => ({ ...p, [q.id]: e.target.value }))}
                    placeholder="Share your thoughts..."
                  />
                )}
              </div>
            ))}

            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? "Submitting..." : "Submit Feedback"}
            </button>
          </form>
        )}
      </div>
    </section>
  );
}
