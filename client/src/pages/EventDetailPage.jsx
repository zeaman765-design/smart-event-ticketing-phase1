import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { apiRequest } from "../api.js";
import { useAuth } from "../context/AuthContext.jsx";

export default function EventDetailPage() {
  const { id } = useParams();
  const { user, token } = useAuth();
  const navigate = useNavigate();

  const [event, setEvent] = useState(null);
  const [quantities, setQuantities] = useState({});
  const [promoCodeInput, setPromoCodeInput] = useState("");
  const [appliedPromo, setAppliedPromo] = useState(null);
  const [promoStatus, setPromoStatus] = useState("");
  const [order, setOrder] = useState(null);
  const [provider, setProvider] = useState("MPESA");
  const [phoneNumber, setPhoneNumber] = useState("0712345678");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [paymentMessage, setPaymentMessage] = useState("");

  async function loadEvent() {
    setLoading(true);
    try {
      const data = await apiRequest(`/api/events/${id}`);
      setEvent(data.event);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadEvent();
  }, [id]);

  function setQty(ticketTypeId, val) {
    const num = Math.max(0, Number(val) || 0);
    setQuantities((prev) => ({ ...prev, [ticketTypeId]: num }));
  }

  async function handleApplyPromo() {
    setPromoStatus("");
    setError("");
    const code = promoCodeInput.trim().toUpperCase();
    if (!code) {
      setAppliedPromo(null);
      return;
    }
    try {
      const data = await apiRequest(`/api/events/${event.id}/validate-promo`, {
        method: "POST",
        body: { code },
      });
      setAppliedPromo(data);
      setPromoStatus(
        data.discountType === "PERCENTAGE"
          ? `Applied ${data.code}: ${data.discountValue}% off`
          : `Applied ${data.code}: ${event.currency} ${data.discountValue} off`
      );
    } catch (err) {
      setAppliedPromo(null);
      setPromoStatus(err.message);
    }
  }

  async function handleCreateOrder(e) {
    e.preventDefault();
    setError("");
    setPaymentMessage("");

    if (!user) {
      navigate("/login");
      return;
    }

    const items = Object.entries(quantities)
      .filter(([, qty]) => qty > 0)
      .map(([ticketTypeId, quantity]) => ({ ticketTypeId, quantity }));

    if (items.length === 0) {
      setError("Please select at least 1 ticket.");
      return;
    }

    setSubmitting(true);
    try {
      const data = await apiRequest("/api/orders", {
        method: "POST",
        token,
        body: {
          eventId: event.id,
          items,
          ...(appliedPromo?.code ? { promoCode: appliedPromo.code } : promoCodeInput.trim() ? { promoCode: promoCodeInput.trim() } : {}),
        },
      });
      setOrder(data.order);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDemoPay(outcome) {
    if (!order) return;
    setError("");
    setPaymentMessage("");
    setSubmitting(true);
    try {
      const data = await apiRequest(`/api/orders/${order.id}/demo-pay`, {
        method: "POST",
        token,
        body: { provider, phoneNumber, outcome },
      });

      if (data.failed) {
        setOrder(null);
        setError("Simulated payment failed. No tickets were issued. You can try again.");
        await loadEvent();
        return;
      }

      setPaymentMessage(
        `Demo payment confirmed! ${data.tickets.length} QR ticket(s) issued.`
      );
      setOrder(null);
      setQuantities({});
      await loadEvent();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) return <p className="muted" style={{ marginTop: "24px" }}>Loading event...</p>;
  if (!event) return <div className="alert alert-error" style={{ marginTop: "24px" }}>{error || "Event not found."}</div>;

  return (
    <section style={{ marginTop: "24px" }}>
      <Link to="/" className="muted" style={{ display: "inline-block", marginBottom: "14px" }}>
        ← Back to events
      </Link>

      {event.status === "CANCELLED" && (
        <div className="alert alert-error">
          <strong>Event Cancelled:</strong> This event has been cancelled by the organizer.
        </div>
      )}

      <div className="grid-2">
        <div className="card">
          <div style={{ display: "flex", gap: "8px", marginBottom: "10px" }}>
            <span className="badge">{event.category}</span>
            <span className={`badge ${event.status === "PUBLISHED" ? "badge-green" : "badge-red"}`}>
              {event.status}
            </span>
          </div>
          <h1>{event.title}</h1>
          <p className="muted" style={{ marginBottom: "14px" }}>
            Organized by <strong>{event.organizer?.fullName}</strong>
          </p>
          <p style={{ lineHeight: 1.6 }}>{event.description}</p>
          <hr style={{ border: "none", borderTop: "1px solid var(--border)", margin: "16px 0" }} />
          <p style={{ margin: "6px 0" }}><strong>Venue:</strong> {event.venue}</p>
          <p style={{ margin: "6px 0" }}><strong>Starts:</strong> {new Date(event.startsAt).toLocaleString()}</p>
          <p style={{ margin: "6px 0" }}><strong>Ends:</strong> {new Date(event.endsAt).toLocaleString()}</p>
        </div>

        <div className="card">
          <h2>Tickets</h2>
          {error && <div className="alert alert-error">{error}</div>}
          {paymentMessage && (
            <div className="alert alert-success">
              {paymentMessage}{" "}
              <Link to="/my-tickets" style={{ textDecoration: "underline", fontWeight: 700 }}>
                View My Tickets
              </Link>
            </div>
          )}

          {event.status !== "PUBLISHED" ? (
            <p className="muted">Ticket sales are currently closed for this event.</p>
          ) : !order ? (
            <form onSubmit={handleCreateOrder} className="form-stack">
              {event.ticketTypes.map((tt) => {
                const remaining = Math.max(0, tt.quantity - tt.sold);
                const expired = tt.salesEnd && new Date(tt.salesEnd) < new Date();
                return (
                  <div
                    key={tt.id}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: "12px",
                      padding: "12px",
                      border: "1px solid var(--border)",
                      borderRadius: "8px",
                    }}
                  >
                    <div>
                      <strong>{tt.name}</strong>
                      <div className="muted" style={{ fontSize: "13px" }}>
                        {event.currency} {Number(tt.price)} · {remaining} left
                      </div>
                    </div>
                    <input
                      type="number"
                      min="0"
                      max={remaining}
                      disabled={remaining === 0 || expired}
                      value={quantities[tt.id] || 0}
                      onChange={(e) => setQty(tt.id, e.target.value)}
                      style={{ width: "76px", padding: "8px", borderRadius: "6px", border: "1px solid var(--border)" }}
                    />
                  </div>
                );
              })}

              <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                <input
                  type="text"
                  value={promoCodeInput}
                  onChange={(e) => {
                    setPromoCodeInput(e.target.value);
                    if (appliedPromo) setAppliedPromo(null);
                  }}
                  placeholder="Promo code (optional)"
                  style={{ flex: 1, padding: "8px 10px", borderRadius: "6px", border: "1px solid var(--border)" }}
                />
                <button type="button" className="btn btn-outline btn-sm" onClick={handleApplyPromo}>
                  Apply
                </button>
              </div>
              {promoStatus && (
                <p className="muted" style={{ fontSize: "13px", color: appliedPromo ? "#166534" : "#991b1b" }}>
                  {promoStatus}
                </p>
              )}

              <button type="submit" className="btn btn-primary" disabled={submitting}>
                {user ? (submitting ? "Creating order..." : "Continue to Demo Payment") : "Log in to Buy Tickets"}
              </button>
            </form>
          ) : (
            <div className="demo-box">
              <span className="badge badge-amber" style={{ marginBottom: "8px" }}>
                DEMO PAYMENT SANDBOX
              </span>
              <h3>Order Total: {order.currency} {Number(order.totalAmount)}</h3>
              <p className="muted" style={{ marginBottom: "12px" }}>
                This is a simulated payment step for demonstration. No real M-Pesa or card charge will occur.
              </p>

              <div className="form-stack">
                <div className="field">
                  <label>Payment Method (Demo)</label>
                  <select value={provider} onChange={(e) => setProvider(e.target.value)}>
                    <option value="MPESA">M-Pesa STK Push (Demo)</option>
                    <option value="CARD">Card Payment (Demo)</option>
                    <option value="MANUAL_DEMO">Manual Demo Confirmation</option>
                  </select>
                </div>

                {provider === "MPESA" && (
                  <div className="field">
                    <label>Demo M-Pesa Phone Number</label>
                    <input
                      type="text"
                      value={phoneNumber}
                      onChange={(e) => setPhoneNumber(e.target.value)}
                      placeholder="0712345678"
                    />
                  </div>
                )}

                <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={submitting}
                    onClick={() => handleDemoPay("SUCCESS")}
                  >
                    {submitting ? "Processing..." : "Confirm Demo Payment (Success)"}
                  </button>
                  <button
                    type="button"
                    className="btn btn-outline"
                    disabled={submitting}
                    onClick={() => handleDemoPay("FAIL")}
                  >
                    Simulate Failed Payment
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
