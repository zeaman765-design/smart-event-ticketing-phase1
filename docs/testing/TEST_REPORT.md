# Test Report — Smart Event Ticketing, Attendance Verification & Feedback Portal

**Date:** 2026-12-19  
**QA Engineer:** Senior QA  
**Environment:** Local (`http://localhost:5173` + `http://localhost:3000` + PostgreSQL 16)

---

## 1. Executive Summary
- **Backend Unit Tests (`npm test --prefix server`):** **6 passed, 0 failed** (executed locally).
- **Frontend Production Build (`npm run build --prefix client`):** **PASS** with 1 bundle-size warning (`584.39 KB`, `BUG-04`).
- **Live Browser QA (Passes 1 & 2 via Chrome DevTools):**
  - **15 workflow suites PASSED** across Auth, RBAC, Discovery, Booking, Demo Payment, QR Generation, Duplicate Check-In, Offline Cache Lookup, Feedback Submission/Access Control, Ticket Transfer, Organizer Cancel & Refund, Feedback Summary, CSV Export, and Responsive UI (`1440px`/`768px`/`390px`).
  - **0 critical or high-severity functional failures.**
  - **5 defects logged** in `BUG_REPORT.md` (2 Medium intermittent `500`s on initial/idle DB requests `BUG-01` & `BUG-05`; 3 Low UI/console/build issues `BUG-02`–`BUG-04`).
  - **Blocked / Not Tested:** Physical webcam/phone QR camera scan (`FT-07` hardware), `POST /sync-offline` sync of a new offline check-in, `node server/tests/benchmark.js` (`PT-01`), and direct CLI API security probes (`ST-01`–`ST-05` blocked by `run_command` `powershell` PATH error).

---

## 2. Detailed Execution Results (Pass 1 + Pass 2)

| Test ID | Description | Result | Evidence / Notes |
| --- | --- | --- | --- |
| **UNIT-01** | `npm test --prefix server` (6 unit tests) | **PASS** | 6 passed, 0 failed (local CLI). |
| **BUILD-01** | `npm run build --prefix client` | **PASS** | Built cleanly; Vite warned on `584.39 KB` chunk (`BUG-04`). |
| **FT-01** | Public discovery, search (`tech`), category (`Conference`), reset | **PASS** *(after cold-start)* | Initial `/` load hit `500` (`BUG-01`), then recovered to `200`; search & reset worked. |
| **FT-02** | Register `QA Tester`, duplicate check (`409`), logout, login | **PASS** | `qa.tester.1766171400@evently.local` registered & authenticated. |
| **FT-03** | Admin dashboard (`/admin`) | **PASS** | Loaded 6 users & 2 events (`admin@evently.local`). |
| **FT-04** | Organizer dashboard (`/organizer`) | **PASS** | Loaded KPIs & 2 event cards (`organizer@evently.local`). |
| **FT-05** | Booking, failed demo pay, success demo pay, `/my-tickets` QR | **PASS** | Failed pay issued 0 tickets; success issued `EVT-0FB7E86E` with valid PNG QR `<img>`. |
| **FT-06a** | Ticket Transfer (`FR-15`) | **PASS** | `nonexistent@evently.local` -> `404`; transfer `EVT-FC213408` to `attendee@evently.local` -> `TRANSFERRED` on sender, new `VALID` ticket `EVT-B9E9858E` on recipient. |
| **FT-06b** | Organizer Cancel & Refund (`FR-16`) | **PASS** | `EVT-9F32E60A` marked `REFUNDED`; `Standard` sold decremented `4/100` -> `3/100`. |
| **FT-07a** | Gate Duplicate Check-In on `EVT-0FB7E86E` (`FR-18`, `FR-19`, `FR-20`) | **PASS** *(after retry)* | 1st Manual Lookup hit `500` (`BUG-05`); Search `Verify / Check In` -> `VALID`; 2nd Manual Lookup -> `ALREADY USED` (`10:24:52 PM`). `EVT-INVALID99` -> `INVALID`. |
| **FT-07b** | Gate Offline Cache & Lookup (`FR-21`) | **PASS** *(partial)* | Downloaded 12-ticket cache; Offline Mode lookup of `EVT-0FB7E86E` -> `ALREADY USED (offline cache)`. `POST /sync-offline` with a fresh offline check-in **NOT TESTED**. |
| **FT-07c** | Physical Camera QR Scan (`FR-17`) | **BLOCKED** | Requires physical camera + QR target in front of lens. |
| **FT-08** | Feedback Submit, Duplicate `409`, Unauthorized `403`, Summary, CSV Export | **PASS** | Rating `5` + comment submitted; repeat -> `409`; `staff@evently.local` -> `403`; summary showed `4/7` (`57%`, `Average 5/5`); CSV export returned `200 text/csv`. |
| **FT-09** | Organizer KPIs | **PASS** | Displayed `EVENTS`, `TICKETS SOLD`, `REVENUE (ETB)`, `CHECKED IN`, `ATTENDANCE`. |
| **NT-01** | Invalid login & duplicate registration | **PASS** | `"Invalid email or password."` and `409` duplicate email. |
| **NT-02** | Book `0` tickets | **PASS** | `"Please select at least 1 ticket."`. |
| **NT-03** | Invalid event dates/prices | **NOT TESTED** | Not executed in browser pass. |
| **NT-04** | `ATTENDEE` accessing `/admin`, `/organizer`, `/gate` | **PASS** | Redirected to `/` on all 3 routes. |
| **NT-05** | Repeated QR scan (`ALREADY USED`) & invalid rating | **PASS** | `ALREADY USED` verified in browser; rating regex verified in `UNIT-01`. |
| **ST-01–05** | Direct CLI API probes (SQLi/XSS/IDOR) | **BLOCKED** | `run_command` blocked (`powershell` not in `%PATH%`); IDOR on `/feedback/:ticketId` (`403`) verified in browser. |
| **UT-01** | Responsive layout (`1440x900`, `768x900`, `390x844`) | **PASS** | Zero horizontal overflow/overlap; `BUG-02` & `BUG-03` logged. |
| **PT-01** | `node server/tests/benchmark.js` | **BLOCKED** | `run_command` blocked (`powershell` not in `%PATH%`). |
