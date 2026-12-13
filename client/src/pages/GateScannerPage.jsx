import { useEffect, useRef, useState } from "react";
import { Html5Qrcode } from "html5-qrcode";
import { apiRequest } from "../api.js";
import { useAuth } from "../context/AuthContext.jsx";

export default function GateScannerPage() {
  const { token } = useAuth();
  const [assignedEvents, setAssignedEvents] = useState([]);
  const [selectedEventId, setSelectedEventId] = useState("");
  const [manualCode, setManualCode] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [scanResult, setScanResult] = useState(null);
  const [scanning, setScanning] = useState(false);
  const [offlineMode, setOfflineMode] = useState(false);
  const [offlineCache, setOfflineCache] = useState(null);
  const [pendingQueue, setPendingQueue] = useState([]);
  const [syncMessage, setSyncMessage] = useState("");
  const [error, setError] = useState("");

  const scannerRef = useRef(null);
  const cooldownRef = useRef(false);

  const cacheKey = selectedEventId ? `evently_offline_cache_${selectedEventId}` : "";
  const queueKey = selectedEventId ? `evently_offline_queue_${selectedEventId}` : "";

  useEffect(() => {
    if (!selectedEventId) return;
    try {
      const savedCache = localStorage.getItem(cacheKey);
      setOfflineCache(savedCache ? JSON.parse(savedCache) : null);
      const savedQueue = localStorage.getItem(queueKey);
      setPendingQueue(savedQueue ? JSON.parse(savedQueue) : []);
    } catch {
      setOfflineCache(null);
      setPendingQueue([]);
    }
  }, [selectedEventId, cacheKey, queueKey]);

  useEffect(() => {
    async function loadAssigned() {
      try {
        const data = await apiRequest("/api/gate/events", { token });
        const list = data.events || [];
        setAssignedEvents(list);
        if (list.length > 0) {
          setSelectedEventId(list[0].event.id);
        }
      } catch (err) {
        setError(err.message);
      }
    }
    loadAssigned();
  }, [token]);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, []);

  function verifyAgainstCache(payload) {
    if (!offlineCache || !Array.isArray(offlineCache.tickets)) {
      setScanResult({
        result: "INVALID",
        message: "No offline ticket cache downloaded for this event.",
      });
      return;
    }

    const match = payload.qrToken
      ? offlineCache.tickets.find((t) => t.qrToken === payload.qrToken.trim())
      : offlineCache.tickets.find((t) => t.ticketCode === payload.ticketCode.trim().toUpperCase());

    if (!match || ["CANCELLED", "REFUNDED", "TRANSFERRED"].includes(match.status)) {
      setScanResult({
        result: "INVALID",
        message: "Ticket not found in offline cache or no longer valid.",
      });
      return;
    }

    const alreadyQueued = pendingQueue.find((q) => q.ticketCode === match.ticketCode);
    if (match.status === "CHECKED_IN" || alreadyQueued) {
      setScanResult({
        result: "ALREADY_USED",
        message: "This ticket has already been checked in (offline cache).",
        firstScanAt: alreadyQueued?.scannedAt || match.firstCheckInAt,
        gateName: match.gateName || offlineCache.gateName,
        ticket: {
          ticketCode: match.ticketCode,
          ticketType: match.ticketType,
          attendeeName: match.attendeeName,
        },
      });
      return;
    }

    const nowIso = new Date().toISOString();
    const nextQueue = [...pendingQueue, { ticketCode: match.ticketCode, scannedAt: nowIso }];
    const nextCache = {
      ...offlineCache,
      tickets: offlineCache.tickets.map((t) =>
        t.ticketCode === match.ticketCode
          ? { ...t, status: "CHECKED_IN", firstCheckInAt: nowIso }
          : t
      ),
    };
    setPendingQueue(nextQueue);
    setOfflineCache(nextCache);
    localStorage.setItem(queueKey, JSON.stringify(nextQueue));
    localStorage.setItem(cacheKey, JSON.stringify(nextCache));

    setScanResult({
      result: "VALID",
      message: "Valid ticket (Offline Mode — queued for sync).",
      checkedInAt: nowIso,
      gateName: offlineCache.gateName,
      ticket: {
        ticketCode: match.ticketCode,
        ticketType: match.ticketType,
        attendeeName: match.attendeeName,
      },
    });
  }

  async function handleDownloadCache() {
    if (!selectedEventId) return;
    setError("");
    setSyncMessage("");
    try {
      const data = await apiRequest(`/api/gate/events/${selectedEventId}/offline-cache`, { token });
      localStorage.setItem(cacheKey, JSON.stringify(data));
      setOfflineCache(data);
      setSyncMessage(`Cached ${data.tickets.length} ticket(s) for offline scanning.`);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleSyncOffline() {
    if (!selectedEventId || pendingQueue.length === 0) return;
    setError("");
    setSyncMessage("");
    try {
      const data = await apiRequest(`/api/gate/events/${selectedEventId}/sync-offline`, {
        method: "POST",
        token,
        body: { scans: pendingQueue },
      });
      localStorage.removeItem(queueKey);
      setPendingQueue([]);
      setSyncMessage(
        `Synced ${data.syncedCount} check-in(s). Conflicts: ${data.conflicts?.length || 0}.`
      );
      await handleDownloadCache();
    } catch (err) {
      setError(err.message);
    }
  }

  async function verifyTicket(payload) {
    if (!selectedEventId) return;
    setError("");
    if (offlineMode || (typeof navigator !== "undefined" && !navigator.onLine)) {
      verifyAgainstCache(payload);
      return;
    }
    try {
      const data = await apiRequest(`/api/gate/events/${selectedEventId}/scan`, {
        method: "POST",
        token,
        body: payload,
      });
      setScanResult(data);
    } catch (err) {
      // If network error and offline cache exists, fall back cleanly
      if (!err.status && offlineCache) {
        verifyAgainstCache(payload);
        return;
      }
      setScanResult({
        result: "INVALID",
        message: err.message,
      });
    }
  }

  async function startCamera() {
    if (!selectedEventId) {
      setError("Select an assigned event first.");
      return;
    }
    setError("");
    try {
      const qr = new Html5Qrcode("qr-reader");
      scannerRef.current = qr;
      await qr.start(
        { facingMode: "environment" },
        { fps: 10, qrbox: { width: 240, height: 240 } },
        async (decodedText) => {
          if (cooldownRef.current) return;
          cooldownRef.current = true;
          await verifyTicket({ qrToken: decodedText });
          setTimeout(() => {
            cooldownRef.current = false;
          }, 2500);
        },
        () => {}
      );
      setScanning(true);
    } catch (err) {
      setError("Could not start camera. You can use manual ticket code lookup below.");
      setScanning(false);
    }
  }

  async function stopCamera() {
    if (scannerRef.current) {
      try {
        await scannerRef.current.stop();
        await scannerRef.current.clear();
      } catch {
        // Ignore stop errors if already stopped
      }
      scannerRef.current = null;
    }
    setScanning(false);
  }

  async function handleManualSubmit(e) {
    e.preventDefault();
    if (!manualCode.trim()) return;
    await verifyTicket({ ticketCode: manualCode.trim() });
    setManualCode("");
  }

  async function runTicketSearch(queryText) {
    if (!selectedEventId) return;
    const trimmed = queryText.trim();
    if (!trimmed) {
      setSearchResults([]);
      setHasSearched(false);
      return;
    }
    setSearching(true);
    setError("");
    try {
      const data = await apiRequest(
        `/api/gate/events/${selectedEventId}/search?q=${encodeURIComponent(trimmed)}`,
        { token }
      );
      setSearchResults(data.tickets || []);
      setHasSearched(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setSearching(false);
    }
  }

  async function handleSearchSubmit(e) {
    e.preventDefault();
    await runTicketSearch(searchQuery);
  }

  async function handleCheckInFromSearch(ticketCode) {
    await verifyTicket({ ticketCode });
    if (searchQuery.trim()) {
      await runTicketSearch(searchQuery);
    }
  }

  return (
    <section>
      <div className="section-header">
        <div>
          <h1>Gate Check-In Scanner</h1>
          <p className="muted">Scan attendee QR codes with your phone camera or enter a ticket code manually.</p>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      {assignedEvents.length === 0 ? (
        <div className="card">
          <p className="muted">You have not been assigned to any events yet. Ask an organizer to assign your account.</p>
        </div>
      ) : (
        <div className="grid-2">
          <div className="card">
            <div className="field" style={{ marginBottom: "14px" }}>
              <label>Assigned Event</label>
              <select
                value={selectedEventId}
                onChange={(e) => {
                  setSelectedEventId(e.target.value);
                  setScanResult(null);
                  setSearchResults([]);
                  setHasSearched(false);
                }}
              >
                {assignedEvents.map((a) => (
                  <option key={a.assignmentId} value={a.event.id}>
                    {a.event.title} ({a.gateName}) — {a.event.checkedInCount}/{a.event.totalTickets} checked in
                  </option>
                ))}
              </select>
            </div>

            <div style={{ display: "flex", gap: "10px", marginBottom: "14px", flexWrap: "wrap" }}>
              {!scanning ? (
                <button type="button" className="btn btn-primary" onClick={startCamera}>
                  Start Camera Scanner
                </button>
              ) : (
                <button type="button" className="btn btn-danger" onClick={stopCamera}>
                  Stop Camera
                </button>
              )}
              <button type="button" className="btn btn-outline" onClick={handleDownloadCache}>
                Download Offline Cache
              </button>
              <button
                type="button"
                className={`btn ${offlineMode ? "btn-dark" : "btn-outline"}`}
                onClick={() => setOfflineMode((v) => !v)}
              >
                {offlineMode ? "Offline Mode: ON" : "Offline Mode: OFF"}
              </button>
              {pendingQueue.length > 0 && (
                <button type="button" className="btn btn-primary" onClick={handleSyncOffline}>
                  Sync Offline Scans ({pendingQueue.length})
                </button>
              )}
            </div>

            {offlineCache && (
              <p className="muted" style={{ fontSize: "12px", marginBottom: "10px" }}>
                Offline cache: {offlineCache.tickets.length} tickets (saved {new Date(offlineCache.cachedAt).toLocaleTimeString()}) · Pending sync: {pendingQueue.length}
              </p>
            )}
            {syncMessage && <div className="alert alert-success">{syncMessage}</div>}

            <div
              id="qr-reader"
              style={{
                width: "100%",
                minHeight: scanning ? "260px" : "0px",
                borderRadius: "8px",
                overflow: "hidden",
              }}
            />
          </div>

          <div className="card">
            <h2>Manual Ticket Lookup</h2>
            <p className="muted" style={{ marginBottom: "12px" }}>
              Backup check-in if a QR code cannot be scanned.
            </p>
            <form onSubmit={handleManualSubmit} style={{ display: "flex", gap: "8px" }}>
              <input
                type="text"
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                placeholder="e.g. EVT-A1B2C3D4"
                style={{ flex: 1, padding: "10px", border: "1px solid var(--border)", borderRadius: "8px" }}
              />
              <button type="submit" className="btn btn-dark">Verify</button>
            </form>

            <div style={{ marginTop: "18px", paddingTop: "14px", borderTop: "1px solid var(--border)" }}>
              <h3 style={{ marginBottom: "6px" }}>Search by Attendee Name or Ticket Code</h3>
              <form onSubmit={handleSearchSubmit} style={{ display: "flex", gap: "8px" }}>
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Enter attendee name or EVT-..."
                  style={{ flex: 1, padding: "10px", border: "1px solid var(--border)", borderRadius: "8px" }}
                />
                <button type="submit" className="btn btn-outline" disabled={searching}>
                  {searching ? "Searching..." : "Search"}
                </button>
              </form>

              {hasSearched && (
                <div style={{ marginTop: "12px" }}>
                  {searchResults.length === 0 ? (
                    <p className="muted">No matching tickets found for this event.</p>
                  ) : (
                    <div className="form-stack" style={{ gap: "8px" }}>
                      {searchResults.map((r) => (
                        <div
                          key={r.ticketCode}
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            gap: "10px",
                            padding: "10px",
                            border: "1px solid var(--border)",
                            borderRadius: "8px",
                            flexWrap: "wrap",
                          }}
                        >
                          <div>
                            <strong>{r.attendeeName}</strong> · <span>{r.ticketCode}</span>
                            <div className="muted" style={{ fontSize: "12px" }}>
                              {r.ticketType} ·{" "}
                              <span
                                className={`badge ${
                                  r.status === "VALID"
                                    ? "badge-green"
                                    : r.status === "CHECKED_IN"
                                    ? "badge-amber"
                                    : "badge-red"
                                }`}
                              >
                                {r.status.replace("_", " ")}
                              </span>
                              {r.firstCheckInAt && (
                                <> · Checked in {new Date(r.firstCheckInAt).toLocaleString()} ({r.gateName})</>
                              )}
                            </div>
                          </div>
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => handleCheckInFromSearch(r.ticketCode)}
                          >
                            Verify / Check In
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {scanResult && (
              <div className={`scan-result ${scanResult.result}`}>
                <h2 style={{ marginBottom: "6px" }}>{scanResult.result.replace("_", " ")}</h2>
                <p style={{ margin: "0 0 8px", fontWeight: 500 }}>{scanResult.message}</p>
                {scanResult.ticket && (
                  <div style={{ fontSize: "14px" }}>
                    <div><strong>Code:</strong> {scanResult.ticket.ticketCode}</div>
                    <div><strong>Type:</strong> {scanResult.ticket.ticketType}</div>
                    <div><strong>Attendee:</strong> {scanResult.ticket.attendeeName}</div>
                  </div>
                )}
                {scanResult.firstScanAt && (
                  <div style={{ fontSize: "13px", marginTop: "8px" }}>
                    First scanned at: {new Date(scanResult.firstScanAt).toLocaleString()} ({scanResult.gateName})
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
