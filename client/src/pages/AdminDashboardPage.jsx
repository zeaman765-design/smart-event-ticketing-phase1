import { useEffect, useState } from "react";
import { apiRequest } from "../api.js";
import { useAuth } from "../context/AuthContext.jsx";

export default function AdminDashboardPage() {
  const { token } = useAuth();
  const [users, setUsers] = useState([]);
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function loadData() {
    setLoading(true);
    setError("");
    try {
      const [uData, eData] = await Promise.all([
        apiRequest("/api/admin/users", { token }),
        apiRequest("/api/admin/events", { token }),
      ]);
      setUsers(uData.users || []);
      setEvents(eData.events || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, [token]);

  async function handleOrganizerStatus(userId, organizerStatus) {
    setError("");
    try {
      await apiRequest(`/api/admin/users/${userId}/organizer-status`, {
        method: "PATCH",
        token,
        body: { organizerStatus },
      });
      await loadData();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleToggleActive(userId, isActive) {
    setError("");
    try {
      await apiRequest(`/api/admin/users/${userId}/active`, {
        method: "PATCH",
        token,
        body: { isActive },
      });
      await loadData();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <section>
      <div className="section-header">
        <div>
          <h1>Admin Portal</h1>
          <p className="muted">Approve or suspend organizers, manage users, and monitor all events.</p>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      {loading ? (
        <p className="muted">Loading admin data...</p>
      ) : (
        <div className="form-stack">
          <div className="card">
            <h2>Users &amp; Organizer Approvals</h2>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Email</th>
                    <th>Role</th>
                    <th>Organizer Status</th>
                    <th>Account</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((u) => (
                    <tr key={u.id}>
                      <td>{u.fullName}</td>
                      <td>{u.email}</td>
                      <td><span className="badge">{u.role}</span></td>
                      <td>
                        {u.role === "ORGANIZER" ? (
                          <span
                            className={`badge ${
                              u.organizerStatus === "APPROVED"
                                ? "badge-green"
                                : u.organizerStatus === "SUSPENDED"
                                ? "badge-red"
                                : "badge-amber"
                            }`}
                          >
                            {u.organizerStatus}
                          </span>
                        ) : (
                          <span className="muted">—</span>
                        )}
                      </td>
                      <td>
                        <span className={`badge ${u.isActive ? "badge-green" : "badge-red"}`}>
                          {u.isActive ? "Active" : "Inactive"}
                        </span>
                      </td>
                      <td style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                        {u.role === "ORGANIZER" && u.organizerStatus !== "APPROVED" && (
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => handleOrganizerStatus(u.id, "APPROVED")}
                          >
                            Approve
                          </button>
                        )}
                        {u.role === "ORGANIZER" && u.organizerStatus !== "SUSPENDED" && (
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            onClick={() => handleOrganizerStatus(u.id, "SUSPENDED")}
                          >
                            Suspend
                          </button>
                        )}
                        {u.role !== "ADMIN" && (
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            onClick={() => handleToggleActive(u.id, !u.isActive)}
                          >
                            {u.isActive ? "Deactivate" : "Activate"}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="card">
            <h2>All Events ({events.length})</h2>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Title</th>
                    <th>Organizer</th>
                    <th>Date</th>
                    <th>Status</th>
                    <th>Tickets Issued</th>
                  </tr>
                </thead>
                <tbody>
                  {events.map((ev) => (
                    <tr key={ev.id}>
                      <td>{ev.title}</td>
                      <td>{ev.organizer?.fullName}</td>
                      <td>{new Date(ev.startsAt).toLocaleDateString()}</td>
                      <td><span className="badge">{ev.status}</span></td>
                      <td>{ev._count?.tickets ?? 0}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
