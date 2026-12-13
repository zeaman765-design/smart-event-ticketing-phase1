import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { apiRequest } from "../api.js";
import { useAuth } from "../context/AuthContext.jsx";

export default function MyTicketsPage() {
  const { token } = useAuth();
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [transferEmails, setTransferEmails] = useState({});
  const [transferringId, setTransferringId] = useState(null);

  async function loadTickets() {
    try {
      const data = await apiRequest("/api/orders/my-tickets", { token });
      setTickets(data.tickets || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadTickets();
  }, [token]);

  async function handleTransfer(e, ticket) {
    e.preventDefault();
    const recipientEmail = (transferEmails[ticket.id] || "").trim();
    if (!recipientEmail) return;

    const confirmed = window.confirm(
      `Transfer ticket ${ticket.ticketCode} to ${recipientEmail}? Your current QR code will be permanently invalidated.`
    );
    if (!confirmed) return;

    setError("");
    setNotice("");
    setTransferringId(ticket.id);
    try {
      const data = await apiRequest(`/api/orders/tickets/${ticket.id}/transfer`, {
        method: "POST",
        token,
        body: { recipientEmail },
      });
      setNotice(data.message || "Ticket transferred.");
      setTransferEmails((p) => ({ ...p, [ticket.id]: "" }));
      await loadTickets();
    } catch (err) {
      setError(err.message);
    } finally {
      setTransferringId(null);
    }
  }

  return (
    <section>
      <div className="section-header">
        <div>
          <h1>My Tickets</h1>
          <p className="muted">Show your QR code at the event gate for fast check-in.</p>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {notice && <div className="alert alert-success">{notice}</div>}

      {loading ? (
        <p className="muted">Loading your tickets...</p>
      ) : tickets.length === 0 ? (
        <div className="card">
          <p className="muted" style={{ marginBottom: "12px" }}>You have not purchased any tickets yet.</p>
          <Link to="/" className="btn btn-primary btn-sm">Browse Events</Link>
        </div>
      ) : (
        <div className="grid-3">
          {tickets.map((t) => (
            <article key={t.id} className="card" style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              {t.event.status === "CANCELLED" && (
                <div className="alert alert-warning" style={{ marginBottom: 0, padding: "8px 10px", fontSize: "13px" }}>
                  Notice: This event was cancelled by the organizer.
                </div>
              )}

              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span className="badge">{t.ticketType.name}</span>
                <span
                  className={`badge ${
                    t.status === "VALID"
                      ? "badge-green"
                      : t.status === "CHECKED_IN"
                      ? "badge-amber"
                      : "badge-red"
                  }`}
                >
                  {t.status.replace("_", " ")}
                </span>
              </div>

              <div>
                <h3>{t.event.title}</h3>
                <p className="muted" style={{ fontSize: "13px" }}>
                  {t.event.venue} · {new Date(t.event.startsAt).toLocaleString()}
                </p>
              </div>

              <div className="qr-box">
                <img src={t.qrDataUrl} alt={`QR code for ${t.ticketCode}`} />
                <strong style={{ marginTop: "8px", fontSize: "14px", letterSpacing: "0.5px" }}>
                  {t.ticketCode}
                </strong>
              </div>

              {t.checkIn && (
                <p className="muted" style={{ fontSize: "12px" }}>
                  Checked in at {new Date(t.checkIn.checkedInAt).toLocaleString()} ({t.checkIn.gateName})
                </p>
              )}

              {t.status === "VALID" && t.event.status === "PUBLISHED" && (
                <form
                  onSubmit={(e) => handleTransfer(e, t)}
                  style={{ display: "flex", gap: "6px", flexWrap: "wrap", borderTop: "1px solid var(--border)", paddingTop: "10px" }}
                >
                  <input
                    type="email"
                    required
                    placeholder="Transfer to email..."
                    value={transferEmails[t.id] || ""}
                    onChange={(e) => setTransferEmails((p) => ({ ...p, [t.id]: e.target.value }))}
                    style={{ flex: 1, minWidth: "140px", padding: "6px 8px", border: "1px solid var(--border)", borderRadius: "6px", fontSize: "13px" }}
                  />
                  <button
                    type="submit"
                    className="btn btn-outline btn-sm"
                    disabled={transferringId === t.id}
                  >
                    {transferringId === t.id ? "Transferring..." : "Transfer"}
                  </button>
                </form>
              )}

              {t.status === "CHECKED_IN" && t.event.feedbackForm?.isActive && !t.feedback && (
                <Link to={`/feedback/${t.id}`} className="btn btn-primary btn-sm">
                  Submit Event Feedback
                </Link>
              )}

              {t.feedback && (
                <span className="badge badge-green" style={{ textAlign: "center" }}>
                  Feedback Submitted
                </span>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
