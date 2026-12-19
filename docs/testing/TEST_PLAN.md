# Test Plan — Smart Event Ticketing, Attendance Verification & Feedback Portal

**Course Reference:** CSE 3205 — Chapter 5: Coding and Testing (Test Plan, Test Procedure, Test Report, SPRs)  
**System Under Test:** Evently (`client/` React + Vite on `:5173`, `server/` Express + Prisma + PostgreSQL on `:3000`)  
**Testing Mode:** Non-destructive QA audit and verification using isolated test accounts/data; no schema or application code changes during Pass 1.

---

## 1. Scope & Objectives
- Verify all implemented functional workflows (`FR-01`–`FR-28`, noting external-credential items `FR-11`/`FR-12` live gateway and `FR-27` PDF).
- Verify negative/boundary inputs using **ALAC (Act Like A Customer)** test cases: wrong inputs, illegal combinations, missing fields, zero/negative values, and excessive/duplicate requests.
- Verify security controls: authentication, RBAC, IDOR, XSS, SQLi resilience, QR HMAC signature verification, and no secret exposure.
- Verify database consistency (PostgreSQL + Prisma constraints & transactions).
- Verify UI/UX responsiveness at **1440px (Desktop)**, **768px (Tablet)**, and **390px (Mobile)**, checking for console/network errors.
- Measure page load and API response times.

## 2. Test Levels (per CSE 3205)
1. **Unit / Component Testing:** `server/tests/core.test.js` (`qr.service.js`, `calculateDiscountedTotal`, rating regex, `validateFeedbackTicketAccess`, feedback route middleware).
2. **Integration Testing:** Frontend React pages ↔ Express API ↔ PostgreSQL via Prisma.
3. **Validation & Regression Testing:** Re-verify all previously fixed defects (payment concurrency, draft event privacy, feedback form edit lock, `ETB` currency, duplicate `ticketTypeId` merge, `FR-23` feedback link permissions).
4. **System Testing:** Security, error recovery, boundary/negative inputs, and controlled latency benchmarking (`server/tests/benchmark.js`).
5. **UI / Acceptance Testing:** Multi-viewport browser inspection (`1440px`, `768px`, `390px`).

## 3. Roles & Test Environment
- **Roles:** `ADMIN`, `ORGANIZER` (Pending/Approved/Suspended), `ATTENDEE`, `GATE_STAFF`.
- **Environment Constraints:**
  - `run_command` in the AI host environment currently fails with `exec: "...\powershell": executable file not found in %PATH%`, so CLI commands (`npm test`, `npm run build`, `node tests/benchmark.js`) are marked **BLOCKED / NOT TESTED** unless executed via live browser/API or local user terminal.

## 4. Test Completion Criteria
- All planned test cases executed or explicitly marked `BLOCKED` / `NOT TESTED` with exact reason.
- Every confirmed defect logged in `BUG_REPORT.md` (SPR format) with reproduction steps and severity.
- Complete traceability recorded in `REQUIREMENT_TRACEABILITY.md` and summarized in `TEST_REPORT.md`.
