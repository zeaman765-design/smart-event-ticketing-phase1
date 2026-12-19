# Requirement Traceability Matrix — Evently

| Req ID | Requirement Summary | Implementation Files | Test Case ID(s) | Status |
| --- | --- | --- | --- | --- |
| FR-01 | Register & login | `auth.controller.js`, `LoginPage.jsx`, `RegisterPage.jsx` | FT-02, NT-01 | PASS (Live Browser) |
| FR-02 | Role-based access | `auth.js`, `App.jsx` | FT-03, NT-04, ST-01 | PASS (UI Redirects) |
| FR-03 | Forgot/reset password | `auth.controller.js`, `ForgotPasswordPage.jsx`, `ResetPasswordPage.jsx` | ST-01 | NOT TESTED |
| FR-04 | Admin approve/suspend organizer | `admin.controller.js`, `AdminDashboardPage.jsx` | FT-03 | PASS (Dashboard Load) |
| FR-05 | Create, edit, publish, cancel events | `event.controller.js`, `OrganizerDashboardPage.jsx` | FT-04, NT-03, ST-03 | PASS (Dashboard Load) |
| FR-06 | Ticket types + salesEnd | `event.controller.js`, `OrganizerDashboardPage.jsx` | FT-04, NT-03 | PASS (Displayed) |
| FR-07 | Stop sales when sold out/expired | `order.controller.js`, `payment.service.js`, `EventDetailPage.jsx` | NT-02 | PASS (Promo/Disabled) |
| FR-08 | Assign gate staff | `event.controller.js`, `OrganizerDashboardPage.jsx` | FT-04, ST-02 | PASS (Staff Assigned) |
| FR-09 | Promo & discount codes | `event.controller.js`, `order.controller.js`, `EventDetailPage.jsx` | FT-05, UNIT-01 | PASS (Unit Test) |
| FR-10 | Browse & search published events | `event.controller.js`, `EventsPage.jsx` | FT-01, ST-04 | PASS (After Cold-Start) |
| FR-11 | M-Pesa / Card payments | `payment.service.js` (Demo Sandbox + Daraja adapter) | FT-05 | PASS (Demo Sandbox) |
| FR-12 | Issue tickets only after payment | `payment.service.js` | FT-05, ST-02 | PASS (Live Browser) |
| FR-13 | Signed QR codes | `qr.service.js` | FT-05, UNIT-01 | PASS (Unit + Browser) |
| FR-14 | Email e-tickets + My Tickets | `email.service.js`, `MyTicketsPage.jsx` | FT-05 | PASS (My Tickets QR) |
| FR-15 | Transfer ticket & invalidate old QR | `order.controller.js`, `MyTicketsPage.jsx` | FT-06a | PASS (Live Browser) |
| FR-16 | Cancel & refund ticket | `event.controller.js`, `OrganizerDashboardPage.jsx` | FT-06b | PASS (Live Browser) |
| FR-17 | Browser camera QR scan | `GateScannerPage.jsx` | FT-07c | BLOCKED (Hardware Camera) |
| FR-18 | Valid / Already Used / Invalid | `gate.controller.js`, `GateScannerPage.jsx` | FT-07a, NT-05 | PASS (Live Browser) |
| FR-19 | Record check-in time, gate, staff | `gate.controller.js` | FT-07a | PASS (Live Browser) |
| FR-20 | Search by code or attendee name | `gate.controller.js`, `GateScannerPage.jsx` | FT-07a | PASS (Live Browser) |
| FR-21 | Offline QR cache & sync | `gate.controller.js`, `GateScannerPage.jsx` | FT-07b | PARTIAL (Cache/Lookup PASS; Sync NOT TESTED) |
| FR-22 | Feedback form (rating/MC/comment) | `feedback.controller.js`, `OrganizerDashboardPage.jsx` | FT-08 | PASS (Live Browser) |
| FR-23 | Feedback link emails | `scheduler.service.js`, `feedback.controller.js` | FT-08, UNIT-01 | PASS (Unit + Link Verified) |
| FR-24 | Checked-in only, once per ticket | `feedback.controller.js`, `FeedbackPage.jsx` | FT-08, UNIT-01 | PASS (Live Browser `409`/`403`) |
| FR-25 | Organizer stats + 30s refresh | `event.controller.js`, `OrganizerDashboardPage.jsx` | FT-09 | PASS (KPIs Loaded) |
| FR-26 | Feedback summaries | `feedback.controller.js`, `OrganizerDashboardPage.jsx` | FT-08 | PASS (Live Browser) |
| FR-27 | Export CSV | `event.controller.js`, `OrganizerDashboardPage.jsx` | FT-08 | PASS (CSV 200; PDF Missing) |
| FR-28 | Event change/cancel notifications | `event.controller.js`, `MyTicketsPage.jsx` | FT-04 | NOT TESTED |
