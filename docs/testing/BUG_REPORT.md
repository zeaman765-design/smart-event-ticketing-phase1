# Bug Report (SPR Log) — Evently

**QA Pass Date:** 2026-12-19  
**Phase 3 Fixes Applied:** 2026-12-19 (Awaiting local `npm test`, `vite build`, and live browser re-verification after server restart)

---

## Confirmed Defects

### BUG-01 — Initial `GET /api/events?` Returned `500` on Cold-Start Page Load
- **Feature:** Public Event Discovery (`EventsPage.jsx` / `GET /api/events`)
- **Severity:** Medium
- **Steps to Reproduce:**
  1. Open `http://localhost:5173/` on a fresh browser session (with a stale token in `localStorage` from an earlier session).
  2. Observe initial network requests in DevTools.
- **Expected Result:** `GET /api/events?` returns HTTP `200` on the very first request and displays published events immediately.
- **Actual Result:** The first `GET http://localhost:3000/api/events?` returned HTTP `500` (`{"message":"Failed to load events."}`), and `GET http://localhost:3000/api/auth/me` returned `401`. Subsequent requests immediately returned `200` and loaded `ASTU Technology Innovation Day`.
- **Evidence:** Chrome DevTools network log during initial `/` load.
- **Root Cause (Suspected):** Transient backend/Prisma connection warmup or cold-start race on the very first query after server startup.
- **Suggested Fix:** Ensure Prisma connects eagerly on server startup (`await prisma.$connect()` before `app.listen`) and log detailed error stacks on `listPublishedEvents` during development.

---

### BUG-02 — Missing `favicon.ico` Returns `404 Not Found`
- **Feature:** Frontend Static Assets (`client/index.html`)
- **Severity:** Low
- **Steps to Reproduce:**
  1. Open `http://localhost:5173/` with Chrome DevTools Console/Network open.
- **Expected Result:** Zero `404` console/network errors on page load.
- **Actual Result:** `GET http://localhost:5173/favicon.ico` returns `404 (Not Found)`.
- **Evidence:** Chrome DevTools network & console logs.
- **Root Cause:** No `favicon.ico` or inline SVG `<link rel="icon">` is defined in `client/index.html` or `client/public/`.
- **Suggested Fix:** Add a minimal `<link rel="icon" type="image/svg+xml" href="data:image/svg+xml,..." />` to `client/index.html`.

---

### BUG-03 — Form Accessibility & Autocomplete Console Warnings
- **Feature:** Login, Registration, and Event Filter Forms
- **Severity:** Low
- **Steps to Reproduce:**
  1. Open `/`, `/login`, or `/register` in Chrome with DevTools Issues/Console enabled.
- **Expected Result:** Form inputs have associated `<label htmlFor>`, `id`/`name`, and `autocomplete` attributes with no browser accessibility warnings.
- **Actual Result:** Chrome DevTools reported:
  - `No label associated with a form field`
  - `A form field element should have an id or name attribute`
  - `Input elements should have autocomplete attributes`
- **Evidence:** Chrome DevTools Console/Issues panel.
- **Root Cause:** Inputs in `LoginPage.jsx`, `RegisterPage.jsx`, and `EventsPage.jsx` omit `id`, `name`, `htmlFor`, and `autoComplete` attributes.
- **Suggested Fix:** Add `id`, `name`, `htmlFor`, and `autoComplete` attributes to auth and filter inputs.

---

### BUG-04 — Vite Production Bundle Size Warning (`584.39 KB`)
- **Feature:** Frontend Production Build (`npm run build --prefix client`)
- **Severity:** Low
- **Steps to Reproduce:**
  1. Run `npm run build --prefix client`.
- **Expected Result:** Main JS bundle stays under Vite's 500 KB warning threshold.
- **Actual Result:** Build succeeded, but Vite emitted a chunk-size warning (`584.39 KB`).
- **Evidence:** Local build output reported by user.
- **Root Cause:** `html5-qrcode` (used only on `GateScannerPage.jsx`) is statically imported in the main bundle.
- **Suggested Fix:** Lazy-load `GateScannerPage` with `React.lazy()` + `Suspense` in `client/src/App.jsx` so attendees and organizers do not download the QR scanner library on initial load.

---

### BUG-05 — Intermittent `500` on First `POST /api/gate/events/:eventId/scan` Request
- **Feature:** Gate Ticket Verification (`gate.controller.js` / `GateScannerPage.jsx`)
- **Severity:** Medium
- **Steps to Reproduce:**
  1. Log in as `staff@evently.local` and open `/gate`.
  2. Submit `EVT-0FB7E86E` in **Manual Ticket Lookup**.
- **Expected Result:** `POST /api/gate/events/:eventId/scan` returns HTTP `200` with `VALID` on the first attempt.
- **Actual Result:** The first `POST /api/gate/events/c18dd467-3a34-4783-98ac-34afd752bac6/scan` returned HTTP `500` (`{"message":"Failed to verify ticket."}`), displaying `INVALID` in the UI. Immediate retry via Attendee Search **Verify / Check In** and subsequent Manual Lookup both returned `200 OK` (`VALID` then `ALREADY USED`).
- **Evidence:** Chrome DevTools network log in Pass 2.
- **Root Cause (Suspected):** Same transient Prisma/PostgreSQL idle connection or pool warmup pattern seen in `BUG-01`.
- **Suggested Fix:** Add connection retry/keepalive or eager `prisma.$connect()` and log the exact Prisma error code in `scanOrLookupTicket`.
