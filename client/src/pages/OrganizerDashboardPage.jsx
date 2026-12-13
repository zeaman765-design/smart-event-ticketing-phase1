import { useCallback, useEffect, useRef, useState } from "react";
import { apiRequest } from "../api.js";
import { useAuth } from "../context/AuthContext.jsx";

function toDatetimeLocal(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`;
}

export default function OrganizerDashboardPage() {
  const { user, token } = useAuth();
  const [dashboard, setDashboard] = useState(null);
  const [events, setEvents] = useState([]);
  const [staffCandidates, setStaffCandidates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // Create event form
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("Conference");
  const [venue, setVenue] = useState("");
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");

  // Edit event form
  const [editingEventId, setEditingEventId] = useState(null);
  const [editForm, setEditForm] = useState({
    title: "",
    description: "",
    category: "Conference",
    venue: "",
    startsAt: "",
    endsAt: "",
    bannerUrl: "",
  });
  const [savingEdit, setSavingEdit] = useState(false);

  // Per-event inline forms
  const [ticketForms, setTicketForms] = useState({});
  const [promoForms, setPromoForms] = useState({});
  const [staffForms, setStaffForms] = useState({});
  const [feedbackSummaries, setFeedbackSummaries] = useState({});
  const [eventTicketsMap, setEventTicketsMap] = useState({});
  const [openTicketsEventId, setOpenTicketsEventId] = useState(null);
  const [feedbackBuilderEventId, setFeedbackBuilderEventId] = useState(null);
  const [feedbackQuestions, setFeedbackQuestions] = useState([
    { prompt: "How would you rate this event overall?", type: "RATING", isRequired: true, optionsText: "" },
    { prompt: "What did you enjoy or what should we improve?", type: "COMMENT", isRequired: false, optionsText: "" },
  ]);

  const refreshingRef = useRef(false);

  const loadAll = useCallback(async ({ silent = false } = {}) => {
    if (user?.organizerStatus !== "APPROVED" || !token) {
      setLoading(false);
      return;
    }
    if (refreshingRef.current) return;
    refreshingRef.current = true;
    if (!silent) {
      setLoading(true);
      setError("");
    }
    try {
      const [dashData, evData, staffData] = await Promise.all([
        apiRequest("/api/events/organizer/dashboard", { token }),
        apiRequest("/api/events/organizer/mine", { token }),
        apiRequest("/api/events/organizer/gate-staff", { token }),
      ]);
      setDashboard(dashData);
      setEvents(evData.events || []);
      setStaffCandidates(staffData.staffUsers || []);
    } catch (err) {
      setError(err.message);
    } finally {
      refreshingRef.current = false;
      if (!silent) {
        setLoading(false);
      }
    }
  }, [user?.organizerStatus, token]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (user?.organizerStatus !== "APPROVED" || !token) return undefined;

    const intervalId = setInterval(() => {
      if (typeof document !== "undefined" && document.hidden) return;
      loadAll({ silent: true });
    }, 30000);

    return () => clearInterval(intervalId);
  }, [user?.organizerStatus, token, loadAll]);

  async function handleCreateEvent(e) {
    e.preventDefault();
    setError("");
    setNotice("");
    try {
      await apiRequest("/api/events", {
        method: "POST",
        token,
        body: { title, description, category, venue, startsAt, endsAt },
      });
      setTitle("");
      setDescription("");
      setVenue("");
      setStartsAt("");
      setEndsAt("");
      setNotice("Event created as DRAFT. Add ticket types and click Publish.");
      await loadAll();
    } catch (err) {
      setError(err.message);
    }
  }

  function startEditingEvent(ev) {
    if (editingEventId === ev.id) {
      setEditingEventId(null);
      return;
    }
    setError("");
    setNotice("");
    setEditingEventId(ev.id);
    setEditForm({
      title: ev.title || "",
      description: ev.description || "",
      category: ev.category || "Conference",
      venue: ev.venue || "",
      startsAt: toDatetimeLocal(ev.startsAt),
      endsAt: toDatetimeLocal(ev.endsAt),
      bannerUrl: ev.bannerUrl || "",
    });
  }

  async function handleUpdateEvent(e, eventId) {
    e.preventDefault();
    setError("");
    setNotice("");

    if (
      !editForm.title.trim() ||
      !editForm.description.trim() ||
      !editForm.category.trim() ||
      !editForm.venue.trim() ||
      !editForm.startsAt ||
      !editForm.endsAt
    ) {
      setError("All required event fields must be filled in.");
      return;
    }

    const startDate = new Date(editForm.startsAt);
    const endDate = new Date(editForm.endsAt);
    if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime()) || endDate <= startDate) {
      setError("Event end date/time must be after start date/time.");
      return;
    }

    setSavingEdit(true);
    try {
      await apiRequest(`/api/events/${eventId}`, {
        method: "PUT",
        token,
        body: {
          title: editForm.title.trim(),
          description: editForm.description.trim(),
          category: editForm.category.trim(),
          venue: editForm.venue.trim(),
          startsAt: startDate.toISOString(),
          endsAt: endDate.toISOString(),
          bannerUrl: editForm.bannerUrl.trim() || null,
        },
      });
      setEditingEventId(null);
      setNotice("Event updated.");
      await loadAll({ silent: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleAddTicketType(e, eventId) {
    e.preventDefault();
    setError("");
    setNotice("");
    const form = ticketForms[eventId] || {};

    let salesEndIso = null;
    if (form.salesEnd) {
      const parsedDeadline = new Date(form.salesEnd);
      if (Number.isNaN(parsedDeadline.getTime())) {
        setError("Please enter a valid ticket sales deadline.");
        return;
      }
      salesEndIso = parsedDeadline.toISOString();
    }

    try {
      await apiRequest(`/api/events/${eventId}/ticket-types`, {
        method: "POST",
        token,
        body: {
          name: form.name,
          price: Number(form.price),
          quantity: Number(form.quantity),
          ...(salesEndIso ? { salesEnd: salesEndIso } : {}),
        },
      });
      setTicketForms((p) => ({
        ...p,
        [eventId]: { name: "", price: "", quantity: "", salesEnd: "" },
      }));
      setNotice("Ticket type added.");
      await loadAll({ silent: true });
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleCreatePromoCode(e, eventId) {
    e.preventDefault();
    setError("");
    setNotice("");
    const pf = promoForms[eventId] || {};
    try {
      await apiRequest(`/api/events/${eventId}/promo-codes`, {
        method: "POST",
        token,
        body: {
          code: pf.code,
          discountType: pf.discountType || "PERCENTAGE",
          discountValue: Number(pf.discountValue),
          usageLimit: pf.usageLimit ? Number(pf.usageLimit) : null,
          expiresAt: pf.expiresAt ? new Date(pf.expiresAt).toISOString() : null,
        },
      });
      setPromoForms((p) => ({
        ...p,
        [eventId]: { code: "", discountType: "PERCENTAGE", discountValue: "", usageLimit: "", expiresAt: "" },
      }));
      setNotice("Promo code created.");
      await loadAll({ silent: true });
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleTogglePromo(eventId, promoId) {
    setError("");
    try {
      await apiRequest(`/api/events/${eventId}/promo-codes/${promoId}/toggle`, {
        method: "POST",
        token,
      });
      await loadAll({ silent: true });
    } catch (err) {
      setError(err.message);
    }
  }

  async function handlePublish(eventId) {
    setError("");
    setNotice("");
    try {
      await apiRequest(`/api/events/${eventId}/publish`, { method: "POST", token });
      setNotice("Event published! Attendees can now browse and buy tickets.");
      await loadAll();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleCancel(eventId) {
    setError("");
    setNotice("");
    try {
      await apiRequest(`/api/events/${eventId}/cancel`, { method: "POST", token });
      setNotice("Event cancelled. Ticket holders will see a cancellation notice.");
      await loadAll();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDeleteDraft(ev) {
    const confirmed = window.confirm(
      `Delete draft event "${ev.title}"? This action cannot be undone.`
    );
    if (!confirmed) return;

    setError("");
    setNotice("");
    try {
      await apiRequest(`/api/events/${ev.id}`, { method: "DELETE", token });
      setNotice(`Draft event "${ev.title}" deleted.`);
      await loadAll();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleRestoreEvent(ev) {
    const confirmed = window.confirm(
      "Restore this event to PUBLISHED? Attendees will be able to view and purchase tickets again."
    );
    if (!confirmed) return;

    setError("");
    setNotice("");
    try {
      await apiRequest(`/api/events/${ev.id}/publish`, { method: "POST", token });
      setNotice(`Event "${ev.title}" restored to PUBLISHED.`);
      await loadAll();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleAssignStaff(e, eventId) {
    e.preventDefault();
    setError("");
    setNotice("");
    const form = staffForms[eventId] || {};
    if (!form.userId) return;
    try {
      await apiRequest(`/api/events/${eventId}/staff`, {
        method: "POST",
        token,
        body: { userId: form.userId, gateName: form.gateName || "Main Gate" },
      });
      setNotice("Gate staff assigned.");
      await loadAll();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleRemoveStaff(eventId, userId) {
    try {
      await apiRequest(`/api/events/${eventId}/staff/${userId}`, {
        method: "DELETE",
        token,
      });
      await loadAll();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleSaveFeedbackForm(e, eventId) {
    e.preventDefault();
    setError("");
    setNotice("");

    const formattedQuestions = [];
    for (const q of feedbackQuestions) {
      if (!q.prompt || !q.prompt.trim()) {
        setError("Each feedback question needs a prompt.");
        return;
      }
      if (q.type === "MULTIPLE_CHOICE") {
        const parsedOptions = Array.from(
          new Set(
            String(q.optionsText || "")
              .split(",")
              .map((opt) => opt.trim())
              .filter(Boolean)
          )
        );
        if (parsedOptions.length < 2) {
          setError(`Multiple-choice question "${q.prompt.trim()}" needs at least 2 unique options.`);
          return;
        }
        formattedQuestions.push({
          prompt: q.prompt.trim(),
          type: q.type,
          isRequired: Boolean(q.isRequired),
          options: parsedOptions,
        });
      } else {
        formattedQuestions.push({
          prompt: q.prompt.trim(),
          type: q.type,
          isRequired: Boolean(q.isRequired),
        });
      }
    }

    try {
      await apiRequest(`/api/feedback/events/${eventId}/form`, {
        method: "POST",
        token,
        body: { questions: formattedQuestions },
      });
      setFeedbackBuilderEventId(null);
      setNotice("Feedback form saved for event.");
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleLoadFeedbackSummary(eventId) {
    try {
      const data = await apiRequest(`/api/feedback/events/${eventId}/summary`, { token });
      setFeedbackSummaries((p) => ({ ...p, [eventId]: data }));
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleExportCsv(ev) {
    setError("");
    try {
      const baseUrl = import.meta.env.VITE_API_URL || "http://localhost:3000";
      const response = await fetch(`${baseUrl}/api/events/${ev.id}/export-csv`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.message || "Failed to export CSV.");
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${ev.title.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "event"}-attendees.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleSendFeedbackLinks(eventId) {
    setError("");
    setNotice("");
    try {
      const data = await apiRequest(`/api/feedback/events/${eventId}/send-links`, {
        method: "POST",
        token,
      });
      setNotice(data.message || "Feedback links dispatched.");
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleToggleTickets(eventId) {
    if (openTicketsEventId === eventId) {
      setOpenTicketsEventId(null);
      return;
    }
    setError("");
    try {
      const data = await apiRequest(`/api/events/${eventId}/tickets`, { token });
      setEventTicketsMap((p) => ({ ...p, [eventId]: data.tickets || [] }));
      setOpenTicketsEventId(eventId);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleRefundTicket(eventId, ticket) {
    const confirmed = window.confirm(
      `Cancel & refund ticket ${ticket.ticketCode} (${ticket.attendee?.fullName})? This will free 1 ticket back to inventory.`
    );
    if (!confirmed) return;

    setError("");
    setNotice("");
    try {
      const data = await apiRequest(`/api/events/${eventId}/tickets/${ticket.id}/refund`, {
        method: "POST",
        token,
      });
      setNotice(data.message || "Ticket refunded.");
      const refreshed = await apiRequest(`/api/events/${eventId}/tickets`, { token });
      setEventTicketsMap((p) => ({ ...p, [eventId]: refreshed.tickets || [] }));
      await loadAll({ silent: true });
    } catch (err) {
      setError(err.message);
    }
  }

  if (user?.organizerStatus !== "APPROVED") {
    return (
      <section style={{ marginTop: "28px" }}>
        <div className="alert alert-warning">
          <strong>Organizer Approval Required:</strong> Your account status is{" "}
          <strong>{user?.organizerStatus}</strong>. An administrator must approve your account before you can create or manage events.
        </div>
      </section>
    );
  }

  return (
    <section>
      <div className="section-header">
        <div>
          <h1>Organizer Dashboard</h1>
          <p className="muted">Create events, manage tickets, assign gate staff, and track attendance &amp; feedback.</p>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {notice && <div className="alert alert-success">{notice}</div>}

      {dashboard && (
        <div className="stats-grid">
          <div className="stat-card">
            <div className="stat-label">Events</div>
            <div className="stat-value">{dashboard.summary.totalEvents}</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Tickets Sold</div>
            <div className="stat-value">{dashboard.summary.totalTicketsSold}</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Revenue (ETB)</div>
            <div className="stat-value">{dashboard.summary.totalRevenue}</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Checked In</div>
            <div className="stat-value">{dashboard.summary.totalCheckedIn}</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Attendance</div>
            <div className="stat-value">{dashboard.summary.attendancePercentage}%</div>
          </div>
        </div>
      )}

      <div className="card" style={{ marginBottom: "24px" }}>
        <h2>Create New Event</h2>
        <form onSubmit={handleCreateEvent} className="form-stack">
          <div className="form-row">
            <div className="field">
              <label>Event Title</label>
              <input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Tech Summit 2026" />
            </div>
            <div className="field">
              <label>Category</label>
              <select value={category} onChange={(e) => setCategory(e.target.value)}>
                <option value="Conference">Conference</option>
                <option value="Concert">Concert</option>
                <option value="Workshop">Workshop</option>
                <option value="Sports">Sports</option>
                <option value="Club">Club / Campus</option>
                <option value="Church">Church / Community</option>
              </select>
            </div>
            <div className="field">
              <label>Venue</label>
              <input required value={venue} onChange={(e) => setVenue(e.target.value)} placeholder="Main Auditorium" />
            </div>
          </div>

          <div className="field">
            <label>Description</label>
            <textarea required rows={2} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What is this event about?" />
          </div>

          <div className="form-row">
            <div className="field">
              <label>Starts At</label>
              <input type="datetime-local" required value={startsAt} onChange={(e) => setStartsAt(e.target.value)} />
            </div>
            <div className="field">
              <label>Ends At</label>
              <input type="datetime-local" required value={endsAt} onChange={(e) => setEndsAt(e.target.value)} />
            </div>
          </div>

          <div>
            <button type="submit" className="btn btn-primary">Create Event (Draft)</button>
          </div>
        </form>
      </div>

      <h2>Your Events</h2>
      {loading ? (
        <p className="muted">Loading events...</p>
      ) : events.length === 0 ? (
        <div className="card"><p className="muted">No events created yet.</p></div>
      ) : (
        <div className="form-stack">
          {events.map((ev) => {
            const tf = ticketForms[ev.id] || { name: "", price: "", quantity: "", salesEnd: "" };
            const pf = promoForms[ev.id] || { code: "", discountType: "PERCENTAGE", discountValue: "", usageLimit: "", expiresAt: "" };
            const sf = staffForms[ev.id] || { userId: "", gateName: "Main Gate" };
            const fbSummary = feedbackSummaries[ev.id];

            return (
              <div key={ev.id} className="card">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "12px", flexWrap: "wrap" }}>
                  <div>
                    <div style={{ display: "flex", gap: "8px", alignItems: "center", marginBottom: "6px" }}>
                      <span className={`badge ${ev.status === "PUBLISHED" ? "badge-green" : ev.status === "CANCELLED" ? "badge-red" : "badge-amber"}`}>
                        {ev.status}
                      </span>
                      <span className="badge">{ev.category}</span>
                      <span className="muted" style={{ fontSize: "13px" }}>
                        Sold: {ev._count.tickets} · Checked in: {ev.checkedInCount}
                      </span>
                    </div>
                    <h3>{ev.title}</h3>
                    <p className="muted">{ev.venue} · {new Date(ev.startsAt).toLocaleString()}</p>
                  </div>

                  <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                    {ev.status === "DRAFT" && (
                      <>
                        <button type="button" className="btn btn-primary btn-sm" onClick={() => handlePublish(ev.id)}>
                          Publish Event
                        </button>
                        <button type="button" className="btn btn-danger btn-sm" onClick={() => handleDeleteDraft(ev)}>
                          Delete Draft
                        </button>
                      </>
                    )}
                    {ev.status === "PUBLISHED" && (
                      <button type="button" className="btn btn-danger btn-sm" onClick={() => handleCancel(ev.id)}>
                        Cancel Event
                      </button>
                    )}
                    {ev.status === "CANCELLED" && (
                      <button type="button" className="btn btn-primary btn-sm" onClick={() => handleRestoreEvent(ev)}>
                        Restore Event
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() => startEditingEvent(ev)}
                    >
                      {editingEventId === ev.id ? "Close Edit" : "Edit Event"}
                    </button>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() => setFeedbackBuilderEventId(feedbackBuilderEventId === ev.id ? null : ev.id)}
                    >
                      Feedback Form
                    </button>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() => handleLoadFeedbackSummary(ev.id)}
                    >
                      View Feedback
                    </button>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() => handleSendFeedbackLinks(ev.id)}
                    >
                      Send Feedback Links
                    </button>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() => handleToggleTickets(ev.id)}
                    >
                      {openTicketsEventId === ev.id ? "Hide Tickets" : "Manage Tickets"}
                    </button>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() => handleExportCsv(ev)}
                    >
                      Export CSV
                    </button>
                  </div>
                </div>

                {editingEventId === ev.id && (
                  <form
                    onSubmit={(e) => handleUpdateEvent(e, ev.id)}
                    className="demo-box"
                    style={{ background: "var(--surface)", borderColor: "var(--border)" }}
                  >
                    <h3>Edit Event</h3>
                    <div className="form-stack">
                      <div className="form-row">
                        <div className="field">
                          <label>Event Title</label>
                          <input
                            required
                            value={editForm.title}
                            onChange={(e) => setEditForm((p) => ({ ...p, title: e.target.value }))}
                          />
                        </div>
                        <div className="field">
                          <label>Category</label>
                          <select
                            value={editForm.category}
                            onChange={(e) => setEditForm((p) => ({ ...p, category: e.target.value }))}
                          >
                            <option value="Conference">Conference</option>
                            <option value="Concert">Concert</option>
                            <option value="Workshop">Workshop</option>
                            <option value="Sports">Sports</option>
                            <option value="Club">Club / Campus</option>
                            <option value="Church">Church / Community</option>
                          </select>
                        </div>
                        <div className="field">
                          <label>Venue</label>
                          <input
                            required
                            value={editForm.venue}
                            onChange={(e) => setEditForm((p) => ({ ...p, venue: e.target.value }))}
                          />
                        </div>
                      </div>

                      <div className="field">
                        <label>Description</label>
                        <textarea
                          required
                          rows={2}
                          value={editForm.description}
                          onChange={(e) => setEditForm((p) => ({ ...p, description: e.target.value }))}
                        />
                      </div>

                      <div className="form-row">
                        <div className="field">
                          <label>Starts At</label>
                          <input
                            type="datetime-local"
                            required
                            value={editForm.startsAt}
                            onChange={(e) => setEditForm((p) => ({ ...p, startsAt: e.target.value }))}
                          />
                        </div>
                        <div className="field">
                          <label>Ends At</label>
                          <input
                            type="datetime-local"
                            required
                            value={editForm.endsAt}
                            onChange={(e) => setEditForm((p) => ({ ...p, endsAt: e.target.value }))}
                          />
                        </div>
                        <div className="field">
                          <label>Banner URL (optional)</label>
                          <input
                            type="url"
                            value={editForm.bannerUrl}
                            onChange={(e) => setEditForm((p) => ({ ...p, bannerUrl: e.target.value }))}
                            placeholder="https://..."
                          />
                        </div>
                      </div>

                      <div style={{ display: "flex", gap: "8px" }}>
                        <button type="submit" className="btn btn-primary btn-sm" disabled={savingEdit}>
                          {savingEdit ? "Saving..." : "Save Changes"}
                        </button>
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          onClick={() => setEditingEventId(null)}
                          disabled={savingEdit}
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  </form>
                )}

                {/* Ticket Types */}
                <div style={{ marginTop: "16px", paddingTop: "14px", borderTop: "1px solid var(--border)" }}>
                  <strong style={{ fontSize: "14px" }}>Ticket Types</strong>
                  <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", margin: "8px 0 12px" }}>
                    {ev.ticketTypes.length === 0 ? (
                      <span className="muted" style={{ fontSize: "13px" }}>No ticket types yet. Add at least one before publishing.</span>
                    ) : (
                      ev.ticketTypes.map((tt) => (
                        <span key={tt.id} className="badge">
                          {tt.name}: {ev.currency} {Number(tt.price)} ({tt.sold}/{tt.quantity} sold)
                          {tt.salesEnd ? ` · ends ${new Date(tt.salesEnd).toLocaleString()}` : ""}
                        </span>
                      ))
                    )}
                  </div>

                  <form onSubmit={(e) => handleAddTicketType(e, ev.id)} style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                    <input
                      required
                      placeholder="Name (e.g. Regular, VIP)"
                      value={tf.name}
                      onChange={(e) => setTicketForms((p) => ({ ...p, [ev.id]: { ...tf, name: e.target.value } }))}
                      style={{ padding: "7px 10px", border: "1px solid var(--border)", borderRadius: "6px" }}
                    />
                    <input
                      required
                      type="number"
                      min="0"
                      placeholder="Price"
                      value={tf.price}
                      onChange={(e) => setTicketForms((p) => ({ ...p, [ev.id]: { ...tf, price: e.target.value } }))}
                      style={{ width: "110px", padding: "7px 10px", border: "1px solid var(--border)", borderRadius: "6px" }}
                    />
                    <input
                      required
                      type="number"
                      min="1"
                      placeholder="Qty"
                      value={tf.quantity}
                      onChange={(e) => setTicketForms((p) => ({ ...p, [ev.id]: { ...tf, quantity: e.target.value } }))}
                      style={{ width: "90px", padding: "7px 10px", border: "1px solid var(--border)", borderRadius: "6px" }}
                    />
                    <input
                      type="datetime-local"
                      title="Optional ticket sales deadline"
                      aria-label="Sales deadline (optional)"
                      value={tf.salesEnd || ""}
                      onChange={(e) => setTicketForms((p) => ({ ...p, [ev.id]: { ...tf, salesEnd: e.target.value } }))}
                      style={{ padding: "7px 10px", border: "1px solid var(--border)", borderRadius: "6px" }}
                    />
                    <button type="submit" className="btn btn-dark btn-sm">Add Ticket Type</button>
                  </form>
                </div>

                {/* Promo Codes (FR-09) */}
                <div style={{ marginTop: "14px", paddingTop: "14px", borderTop: "1px solid var(--border)" }}>
                  <strong style={{ fontSize: "14px" }}>Promo Codes</strong>
                  <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", margin: "8px 0 10px" }}>
                    {(ev.promoCodes || []).length === 0 ? (
                      <span className="muted" style={{ fontSize: "13px" }}>No promo codes yet.</span>
                    ) : (
                      ev.promoCodes.map((pc) => (
                        <span key={pc.id} className={`badge ${pc.isActive ? "badge-green" : "badge-red"}`}>
                          {pc.code}: {pc.discountType === "PERCENTAGE" ? `${Number(pc.discountValue)}%` : `${ev.currency} ${Number(pc.discountValue)}`} off
                          {" "}({pc.usedCount}{pc.usageLimit ? `/${pc.usageLimit}` : ""} used){" "}
                          <button
                            type="button"
                            onClick={() => handleTogglePromo(ev.id, pc.id)}
                            style={{ border: "none", background: "none", cursor: "pointer", fontWeight: 700, marginLeft: "4px" }}
                          >
                            {pc.isActive ? "Disable" : "Enable"}
                          </button>
                        </span>
                      ))
                    )}
                  </div>
                  <form onSubmit={(e) => handleCreatePromoCode(e, ev.id)} style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                    <input
                      required
                      placeholder="Code (e.g. SAVE20)"
                      value={pf.code}
                      onChange={(e) => setPromoForms((p) => ({ ...p, [ev.id]: { ...pf, code: e.target.value } }))}
                      style={{ width: "140px", padding: "7px 10px", border: "1px solid var(--border)", borderRadius: "6px" }}
                    />
                    <select
                      value={pf.discountType}
                      onChange={(e) => setPromoForms((p) => ({ ...p, [ev.id]: { ...pf, discountType: e.target.value } }))}
                      style={{ padding: "7px 10px", border: "1px solid var(--border)", borderRadius: "6px" }}
                    >
                      <option value="PERCENTAGE">% Off</option>
                      <option value="FIXED">Fixed ({ev.currency})</option>
                    </select>
                    <input
                      required
                      type="number"
                      min="1"
                      placeholder="Value"
                      value={pf.discountValue}
                      onChange={(e) => setPromoForms((p) => ({ ...p, [ev.id]: { ...pf, discountValue: e.target.value } }))}
                      style={{ width: "90px", padding: "7px 10px", border: "1px solid var(--border)", borderRadius: "6px" }}
                    />
                    <input
                      type="number"
                      min="1"
                      placeholder="Max uses"
                      value={pf.usageLimit}
                      onChange={(e) => setPromoForms((p) => ({ ...p, [ev.id]: { ...pf, usageLimit: e.target.value } }))}
                      style={{ width: "95px", padding: "7px 10px", border: "1px solid var(--border)", borderRadius: "6px" }}
                    />
                    <button type="submit" className="btn btn-outline btn-sm">Add Promo</button>
                  </form>
                </div>

                {/* Gate Staff */}
                <div style={{ marginTop: "14px", paddingTop: "14px", borderTop: "1px solid var(--border)" }}>
                  <strong style={{ fontSize: "14px" }}>Assigned Gate Staff</strong>
                  <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", margin: "8px 0 10px" }}>
                    {ev.staff.length === 0 ? (
                      <span className="muted" style={{ fontSize: "13px" }}>No gate staff assigned yet.</span>
                    ) : (
                      ev.staff.map((s) => (
                        <span key={s.id} className="badge badge-green">
                          {s.user.fullName} ({s.gateName || "Main Gate"}){" "}
                          <button
                            type="button"
                            onClick={() => handleRemoveStaff(ev.id, s.userId)}
                            style={{ border: "none", background: "none", cursor: "pointer", fontWeight: 700, marginLeft: "4px" }}
                          >
                            ×
                          </button>
                        </span>
                      ))
                    )}
                  </div>

                  <form onSubmit={(e) => handleAssignStaff(e, ev.id)} style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                    <select
                      required
                      value={sf.userId}
                      onChange={(e) => setStaffForms((p) => ({ ...p, [ev.id]: { ...sf, userId: e.target.value } }))}
                      style={{ padding: "7px 10px", border: "1px solid var(--border)", borderRadius: "6px" }}
                    >
                      <option value="">Select Gate Staff...</option>
                      {staffCandidates.map((u) => (
                        <option key={u.id} value={u.id}>{u.fullName} ({u.email})</option>
                      ))}
                    </select>
                    <input
                      placeholder="Gate name (e.g. Gate A)"
                      value={sf.gateName}
                      onChange={(e) => setStaffForms((p) => ({ ...p, [ev.id]: { ...sf, gateName: e.target.value } }))}
                      style={{ padding: "7px 10px", border: "1px solid var(--border)", borderRadius: "6px" }}
                    />
                    <button type="submit" className="btn btn-outline btn-sm">Assign Staff</button>
                  </form>
                </div>

                {/* Feedback Form Builder */}
                {feedbackBuilderEventId === ev.id && (
                  <form onSubmit={(e) => handleSaveFeedbackForm(e, ev.id)} className="demo-box" style={{ background: "var(--surface)", borderColor: "var(--border)" }}>
                    <h3>Configure Event Feedback Form</h3>
                    <div className="form-stack">
                      {feedbackQuestions.map((q, idx) => (
                        <div key={idx} className="form-stack" style={{ gap: "8px", paddingBottom: "8px", borderBottom: "1px solid var(--border)" }}>
                          <div className="form-row">
                            <input
                              required
                              value={q.prompt}
                              onChange={(e) => {
                                const next = [...feedbackQuestions];
                                next[idx] = { ...next[idx], prompt: e.target.value };
                                setFeedbackQuestions(next);
                              }}
                              placeholder="Question prompt"
                              style={{ padding: "8px", border: "1px solid var(--border)", borderRadius: "6px" }}
                            />
                            <select
                              value={q.type}
                              onChange={(e) => {
                                const next = [...feedbackQuestions];
                                next[idx] = { ...next[idx], type: e.target.value };
                                setFeedbackQuestions(next);
                              }}
                              style={{ padding: "8px", border: "1px solid var(--border)", borderRadius: "6px" }}
                            >
                              <option value="RATING">Rating (1–5)</option>
                              <option value="MULTIPLE_CHOICE">Multiple Choice</option>
                              <option value="COMMENT">Comment</option>
                            </select>
                          </div>

                          {q.type === "MULTIPLE_CHOICE" && (
                            <input
                              required
                              value={q.optionsText || ""}
                              onChange={(e) => {
                                const next = [...feedbackQuestions];
                                next[idx] = { ...next[idx], optionsText: e.target.value };
                                setFeedbackQuestions(next);
                              }}
                              placeholder="Options (comma-separated, min 2, e.g. Great, Good, Fair)"
                              style={{ padding: "8px", border: "1px solid var(--border)", borderRadius: "6px" }}
                            />
                          )}
                        </div>
                      ))}
                      <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          onClick={() =>
                            setFeedbackQuestions((p) => [
                              ...p,
                              { prompt: "", type: "COMMENT", isRequired: false, optionsText: "" },
                            ])
                          }
                        >
                          + Add Question
                        </button>
                        <button type="submit" className="btn btn-primary btn-sm">
                          Save Feedback Form
                        </button>
                      </div>
                    </div>
                  </form>
                )}

                {/* Issued Tickets Management (FR-16) */}
                {openTicketsEventId === ev.id && (
                  <div className="demo-box" style={{ background: "var(--surface)", borderColor: "var(--border)" }}>
                    <h3>Issued Tickets ({(eventTicketsMap[ev.id] || []).length})</h3>
                    {(eventTicketsMap[ev.id] || []).length === 0 ? (
                      <p className="muted">No tickets issued for this event yet.</p>
                    ) : (
                      <div className="table-wrap">
                        <table>
                          <thead>
                            <tr>
                              <th>Code</th>
                              <th>Attendee</th>
                              <th>Type</th>
                              <th>Status</th>
                              <th>Action</th>
                            </tr>
                          </thead>
                          <tbody>
                            {(eventTicketsMap[ev.id] || []).map((t) => (
                              <tr key={t.id}>
                                <td><strong>{t.ticketCode}</strong></td>
                                <td>{t.attendee?.fullName} ({t.attendee?.email})</td>
                                <td>{t.ticketType?.name}</td>
                                <td><span className="badge">{t.status}</span></td>
                                <td>
                                  {t.status === "VALID" ? (
                                    <button
                                      type="button"
                                      className="btn btn-danger btn-sm"
                                      onClick={() => handleRefundTicket(ev.id, t)}
                                    >
                                      Cancel &amp; Refund
                                    </button>
                                  ) : (
                                    <span className="muted">—</span>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}

                {/* Feedback Summary */}
                {fbSummary && (
                  <div className="demo-box" style={{ background: "#f8fafc", borderColor: "var(--border)" }}>
                    <h3>Feedback Summary</h3>
                    <p className="muted" style={{ marginBottom: "10px" }}>
                      Responses: {fbSummary.responseCount} / {fbSummary.checkedInCount} checked-in ({fbSummary.responseRate}% response rate)
                    </p>
                    {fbSummary.questions.map((q) => (
                      <div key={q.id} style={{ marginBottom: "10px" }}>
                        <strong>{q.prompt}</strong>
                        {q.type === "RATING" && (
                          <p className="muted">Average Rating: {q.averageRating ?? "No ratings yet"} / 5 ({q.count} responses)</p>
                        )}
                        {q.type === "MULTIPLE_CHOICE" && (
                          <ul style={{ margin: "4px 0 0 18px", padding: 0 }}>
                            {Object.keys(q.optionCounts || {}).length === 0 ? (
                              <li className="muted">No selections yet.</li>
                            ) : (
                              Object.entries(q.optionCounts).map(([opt, count]) => (
                                <li key={opt} style={{ fontSize: "14px" }}>
                                  {opt}: <strong>{count}</strong>
                                </li>
                              ))
                            )}
                          </ul>
                        )}
                        {q.type === "COMMENT" && (
                          <ul style={{ margin: "4px 0 0 18px", padding: 0 }}>
                            {q.comments.length === 0 ? (
                              <li className="muted">No comments yet.</li>
                            ) : (
                              q.comments.map((c, i) => <li key={i} style={{ fontSize: "14px" }}>{c}</li>)
                            )}
                          </ul>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
