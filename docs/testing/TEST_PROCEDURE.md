# Test Procedure — Evently QA Test Scripts

Each test case uses isolated test data and non-destructive checks.

---

## Suite A: Functional Tests (FT)
- **FT-01 (Health & Discovery):** Open `/` and `/api/health`; verify DB connection and published events list + search/category/date filters.
- **FT-02 (Auth):** Register isolated `ATTENDEE` account, log out, log in, verify JWT session persistence and `/api/auth/me`.
- **FT-03 (Admin Approval):** Log in as `ADMIN`, view users/events, verify organizer approval/suspension & user active toggle controls.
- **FT-04 (Organizer Event Lifecycle):** Log in as approved `ORGANIZER`, create `DRAFT` event (`ETB`), edit details, add ticket types (with/without `salesEnd`), add promo code, assign `GATE_STAFF`, publish, cancel, restore, and delete an unused `DRAFT` event.
- **FT-05 (Booking & Demo Payment):** As `ATTENDEE`, apply promo code, create `PENDING` order, test **Simulate Failed Payment** (0 tickets issued), then **Confirm Demo Payment (Success)** (QR tickets issued + Gmail SMTP confirmation).
- **FT-06 (Ticket Transfer & Refund):** Transfer a `VALID` ticket (old QR invalidated), and test organizer `Cancel & Refund` (ticket marked `REFUNDED`, inventory restored).
- **FT-07 (Gate Scanning & Offline Cache):** As `GATE_STAFF`, search by code/name, scan/verify `VALID` → `ALREADY USED` → `INVALID`, and test offline cache download + offline check-in + sync.
- **FT-08 (Feedback):** Organizer creates form (`RATING`, `MULTIPLE_CHOICE`, `COMMENT`), dispatches links (`Send Feedback Links`), checked-in `ATTENDEE` submits once, organizer views summary & exports CSV.
- **FT-09 (Dashboard Stats & Auto-Refresh):** Verify organizer KPIs (`Events`, `Tickets Sold`, `Revenue (ETB)`, `Checked In`, `Attendance %`) and 30-second silent refresh.

## Suite B: Negative & ALAC Tests (NT)
- **NT-01:** Empty login/register forms, invalid email format, short password (`< 6` chars), wrong password, duplicate email registration.
- **NT-02:** `createOrder` with `0`, `-1`, `1.5` quantities, excessive quantity (`> remaining`), and duplicate `ticketTypeId` entries.
- **NT-03:** `createEvent` with missing fields or `endsAt <= startsAt`; `addTicketType` with negative price or `0` quantity.
- **NT-04:** Unauthorized role access (`ATTENDEE` → `/admin`, `/organizer`, `/gate`; `GATE_STAFF` → `/organizer`).
- **NT-05:** Invalid/forged QR token, repeated scan of same ticket, invalid rating (`0`, `6`, `2.5`), duplicate feedback submission.

## Suite C: Security Tests (ST)
- **ST-01:** Unauthenticated requests to protected endpoints → `401`.
- **ST-02:** IDOR checks (attendee paying/viewing/transferring/submitting feedback for another attendee's order/ticket; organizer editing/deleting/refunding another organizer's event; unassigned gate staff scanning/searching).
- **ST-03:** Draft event privacy (`GET /api/events/:draftId` → `404`).
- **ST-04:** SQLi & XSS payloads in search/title/comment fields (Prisma parameterized queries + React escaping + `escapeHtml` in emails).
- **ST-05:** Sensitive data check (no `passwordHash`, `JWT_SECRET`, `QR_SECRET`, or `SMTP_PASS` in API responses).

## Suite D: UI/UX Responsive & Performance Tests (UT / PT)
- **UT-01:** Inspect `/` and key pages at `1440px` (Desktop), `768px` (Tablet), and `390px` (Mobile) for overflow, overlapping elements, broken buttons/links, and console/network errors.
- **PT-01:** Measure page load and API response times for `/api/health`, `/api/events`, and UI navigation.
