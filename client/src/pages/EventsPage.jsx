import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { apiRequest } from "../api.js";

export default function EventsPage() {
  const [events, setEvents] = useState([]);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("ALL");
  const [date, setDate] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function loadEvents() {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set("search", search.trim());
      if (category !== "ALL") params.set("category", category);
      if (date) params.set("date", date);
      const data = await apiRequest(`/api/events?${params.toString()}`);
      setEvents(data.events || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadEvents();
  }, [category, date]);

  function handleSearchSubmit(e) {
    e.preventDefault();
    loadEvents();
  }

  return (
    <section>
      <div className="section-header">
        <div>
          <h1>Upcoming Events</h1>
          <p className="muted">Browse campus and community events, buy tickets, and get your QR pass.</p>
        </div>
      </div>

      <form className="filter-bar" onSubmit={handleSearchSubmit}>
        <input
          id="events-search"
          name="search"
          aria-label="Search events by name or venue"
          type="text"
          placeholder="Search events by name or venue..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          style={{ flex: "1 1 240px" }}
        />
        <select
          id="events-category"
          name="category"
          aria-label="Filter events by category"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
        >
          <option value="ALL">All Categories</option>
          <option value="Conference">Conference</option>
          <option value="Concert">Concert</option>
          <option value="Workshop">Workshop</option>
          <option value="Sports">Sports</option>
          <option value="Club">Club / Campus</option>
          <option value="Church">Church / Community</option>
        </select>
        <input
          id="events-date"
          name="date"
          aria-label="Filter events by date"
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
        />
        <button type="submit" className="btn btn-primary btn-sm">
          Search
        </button>
        {(search || category !== "ALL" || date) && (
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => {
              setSearch("");
              setCategory("ALL");
              setDate("");
            }}
          >
            Reset
          </button>
        )}
      </form>

      {error && <div className="alert alert-error">{error}</div>}

      {loading ? (
        <p className="muted">Loading events...</p>
      ) : events.length === 0 ? (
        <div className="card">
          <p className="muted">No published events match your search right now.</p>
        </div>
      ) : (
        <div className="grid-3">
          {events.map((ev) => {
            const minPrice = ev.ticketTypes?.length
              ? Math.min(...ev.ticketTypes.map((t) => Number(t.price)))
              : null;
            return (
              <article key={ev.id} className="card" style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", gap: "14px" }}>
                <div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" }}>
                    <span className="badge">{ev.category}</span>
                    <span className="muted" style={{ fontSize: "12px" }}>
                      {new Date(ev.startsAt).toLocaleDateString()}
                    </span>
                  </div>
                  <h3>{ev.title}</h3>
                  <p className="muted" style={{ marginBottom: "10px" }}>
                    {ev.venue} · {new Date(ev.startsAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                  </p>
                  <p style={{ fontSize: "14px", color: "#4b5563", margin: 0 }}>
                    {ev.description.length > 110 ? `${ev.description.slice(0, 110)}...` : ev.description}
                  </p>
                </div>

                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", borderTop: "1px solid var(--border)", paddingTop: "12px" }}>
                  <strong style={{ fontSize: "14px" }}>
                    {minPrice !== null ? `From ${ev.currency} ${minPrice}` : "Tickets TBA"}
                  </strong>
                  <Link to={`/events/${ev.id}`} className="btn btn-dark btn-sm">
                    View &amp; Buy
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
