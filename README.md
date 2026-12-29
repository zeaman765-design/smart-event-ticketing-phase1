# Evently — Smart Event Ticketing, Attendance Verification & Feedback Portal

Evently is a web-based event management and ticketing platform built to simplify event discovery, registration, ticket purchasing, attendance verification, and post-event feedback.

The platform provides attendees with a place to discover events and manage tickets, while organizers can manage events and monitor sales, attendance, and feedback. Authorized gate staff can verify tickets, and administrators have platform oversight capabilities.

> **Project status:** Academic project and demonstration platform. Hosted frontend and backend services are available, but deployment and end-to-end workflows should be tested before relying on them. The project is not a production-certified payment or ticketing system.

## Contents

- [Features](#features)
- [User roles](#user-roles)
- [Technology stack](#technology-stack)
- [Repository structure](#repository-structure)
- [Requirements](#requirements)
- [Local setup](#local-setup)
- [Environment variables](#environment-variables)
- [Database setup](#database-setup)
- [Run the application](#run-the-application)
- [Testing](#testing)
- [Deployment on Render](#deployment-on-render)
- [Payment integration](#payment-integration)
- [Security notes](#security-notes)

## Features

### Authentication and user management
- User registration and login.
- Password hashing with bcrypt.
- JWT-based authentication.
- Role-based access control.
- Password-reset email workflow.

### Event management
- Create, edit, publish, and cancel events.
- Manage event descriptions, dates, venues, and ticket categories.
- Configure ticket prices and quantities.
- View event information through organizer dashboards.
- Notify registered attendees about event updates and cancellations.

### Ticket and order management
- Purchase tickets through a demo payment workflow.
- Generate unique tickets with QR codes.
- Transfer tickets between attendees.
- Support cancellation and refund workflows.
- Track order, payment, and ticket status.

### QR attendance verification
- Generate QR codes for issued tickets.
- Verify tickets using signed QR data and HMAC.
- Allow authorized gate staff to check in attendees.
- Detect invalid, transferred, refunded, and already-used tickets.
- Record check-ins and prevent duplicate attendance scans.
- Support offline scanning and later synchronization.

### Feedback and reporting
- Invite eligible attendees to submit feedback.
- Collect ratings and comments.
- Prevent duplicate feedback submissions.
- Provide organizers with feedback summaries.
- Export attendee information to CSV.
- View ticket sales, revenue, and attendance information in dashboards.

## User roles

| Role | Main responsibilities |
|---|---|
| Attendee | Discover events, purchase and manage tickets, transfer tickets, and submit feedback. |
| Organizer | Create and manage events, monitor ticket sales and attendance, and review feedback. |
| Gate staff | Scan and verify tickets and manage event check-ins. |
| Administrator | Oversee platform operations. |

## Technology stack

| Area | Technology |
|---|---|
| Frontend | React 18, Vite, JavaScript |
| Routing | React Router |
| Backend | Node.js, Express.js |
| Database | PostgreSQL |
| ORM | Prisma 6 |
| Authentication | JWT, bcrypt |
| QR verification | QR codes, HMAC signatures |
| Email | SMTP / Nodemailer |
| Payment | Demo payment workflow; Daraja adapter |
| Testing | Node.js built-in test runner |

## Repository structure

```text
smart-event-ticketing-phase1/
├── client/                 # React + Vite frontend
│   ├── src/
│   ├── .env.example
│   └── package.json
├── server/                 # Express API and Prisma
│   ├── prisma/
│   │   └── schema.prisma
│   ├── src/
│   ├── tests/
│   ├── .env.example
│   └── package.json
├── package.json            # Root development scripts
└── README.md
```

## Requirements

For local development, install:

- Node.js 20 LTS or newer.
- npm.
- PostgreSQL 16 (or a compatible PostgreSQL server).
- A modern web browser.
- SMTP credentials if you want to test email delivery.

## Local setup

### 1. Clone the repository

```bash
git clone https://github.com/zeaman765-design/smart-event-ticketing-phase1.git
cd smart-event-ticketing-phase1
```

### 2. Install dependencies

Install the root development dependency and the frontend/backend dependencies:

```bash
npm install
npm install --prefix server
npm install --prefix client
```

### 3. Create environment files

Create the backend environment file by copying the example:

**Windows PowerShell**
```powershell
Copy-Item server/.env.example server/.env
```

**macOS / Linux**
```bash
cp server/.env.example server/.env
```

Create the frontend environment file:

**Windows PowerShell**
```powershell
Copy-Item client/.env.example client/.env
```

**macOS / Linux**
```bash
cp client/.env.example client/.env
```

Update the values as described in [Environment variables](#environment-variables).

## Environment variables

### Backend: `server/.env`

| Variable | Required | Description |
|---|---:|---|
| `DATABASE_URL` | Yes | PostgreSQL connection string. |
| `CLIENT_URL` | Recommended | Exact frontend origin allowed by CORS, e.g. `http://localhost:5173`. |
| `JWT_SECRET` | Yes for secure use | Secret used to sign authentication tokens. Replace the development example with a strong, unique value. |
| `QR_SECRET` | Yes for secure use | Secret used to sign/verify QR data. Replace the development example with a strong, unique value. |
| `PORT` | No | API port. Defaults to `3000`; hosting providers may inject this value. |
| `NODE_ENV` | No | Runtime environment, such as `development` or `production`. |
| `SMTP_HOST` | No | SMTP server hostname. |
| `SMTP_PORT` | No | SMTP server port; defaults to `587`. |
| `SMTP_USER` | No | SMTP username. |
| `SMTP_PASS` | No | SMTP password or app password. |
| `SMTP_FROM` | No | Sender address shown in outgoing emails. |
| `DARAJA_BASE_URL` | No | Daraja API base URL; defaults to the sandbox endpoint. |
| `DARAJA_CONSUMER_KEY` | No | Daraja consumer key. |
| `DARAJA_CONSUMER_SECRET` | No | Daraja consumer secret. |
| `DARAJA_SHORTCODE` | No | Daraja business shortcode. |
| `DARAJA_PASSKEY` | No | Daraja passkey. |
| `DARAJA_CALLBACK_URL` | No | Public payment callback URL. |
| `PAYMENT_WEBHOOK_SECRET` | No | Secret used to validate payment webhook requests. |

The backend example file contains development defaults. Do not use those defaults for a public deployment.

### Frontend: `client/.env`

| Variable | Required | Description |
|---|---:|---|
| `VITE_API_URL` | Yes for deployment | Base URL of the backend API, without an endpoint path. |

For local development:

```env
VITE_API_URL=http://localhost:3000
```

Vite exposes variables prefixed with `VITE_` to browser code. Never put private credentials or server secrets in frontend environment variables.

## Database setup

1. Create a PostgreSQL database and user for local development.
2. Set `DATABASE_URL` in `server/.env` to the connection string for that database.
3. From the repository root, run:

```bash
npm run db:migrate
```

4. Generate the Prisma Client if needed:

```bash
npm run db:generate --prefix server
```

5. To inspect records with Prisma Studio:

```bash
npm run db:studio
```

**Database safety:** Migrations change database structure. Review migrations and back up important data before applying them. Do not run development migrations against a hosted or production database unless the deployment plan explicitly requires it and the migration has been reviewed.

## Run the application

Start both services from the repository root:

```bash
npm run dev
```

Or run them separately in two terminals:

**Terminal 1 — backend**
```bash
npm run dev --prefix server
```

**Terminal 2 — frontend**
```bash
npm run dev --prefix client
```

Local URLs:

| Service | URL |
|---|---|
| Frontend | http://localhost:5173 |
| Backend API | http://localhost:3000 |
| API health check | http://localhost:3000/api/health |

## Testing

### Backend automated tests

```bash
npm test --prefix server
```

The test suite includes checks for QR generation and signature validation, invalid QR tokens, promotional discount calculations, feedback validation and authorization, and database reconnect behavior.

### Frontend production build

```bash
npm run build --prefix client
```

### Performance benchmark

From the repository root:

```bash
node server/tests/benchmark.js
```

The benchmark measures health and event API request latency, including a concurrent request burst. It is not a substitute for a complete load, security, or production-readiness test.

### Manual browser testing

Important workflows to verify include:

- Registration, login, and logout.
- Event discovery and search.
- Role-based page access.
- Demo ticket purchase and QR ticket generation.
- QR verification and duplicate check-in prevention.
- Ticket transfer, cancellation, and refund workflows.
- Feedback submission and duplicate prevention.
- CSV export.
- Responsive layouts on desktop, tablet, and mobile.

## Deployment on Render

The project is a monorepo with separate frontend and backend services.

### 1. Backend web service

Create a Render **Web Service** connected to this repository.

| Setting | Value |
|---|---|
| Branch | `main` |
| Root Directory | `server` |
| Build Command | `npm install && npx prisma generate && npx prisma migrate deploy` |
| Start Command | `npm start` |

Configure the backend environment variables in Render:

- `DATABASE_URL`: connection string for the hosted PostgreSQL database.
- `CLIENT_URL`: exact public frontend origin.
- `JWT_SECRET`: strong, unique secret.
- `QR_SECRET`: strong, unique secret.
- `NODE_ENV`: `production`.
- Configure SMTP and payment variables only when those integrations are needed.

Render supplies the `PORT` environment variable to web services. The server should listen on that value.

### 2. Frontend static site

Create a Render **Static Site** connected to the same repository.

| Setting | Value |
|---|---|
| Branch | `main` |
| Root Directory | `client` |
| Build Command | `npm run build` |
| Publish Directory | `dist` |

Add this frontend environment variable before building:

```env
VITE_API_URL=https://YOUR-BACKEND-SERVICE.onrender.com
```

Replace the example with the actual backend service URL, then trigger a new frontend deploy after changing the value.

### 3. React Router rewrite

For client-side routes such as `/register` and `/login`, add a Render Static Site rewrite:

| Source | Destination | Action |
|---|---|---|
| `/*` | `/index.html` | Rewrite |

This allows the React application to handle routes instead of Render returning a static-site 404.

### 4. Verify the deployment

- Open the backend health endpoint: `https://YOUR-BACKEND-SERVICE.onrender.com/api/health`.
- Open the frontend home page and refresh a nested route such as `/register`.
- Check the browser Network tab for API request failures.
- Confirm that the backend CORS origin matches the frontend URL exactly.
- Test registration, login, event loading, and the main ticket workflows.

**Current project deployment URLs:**

- Frontend: https://evently-frontend-hepx.onrender.com
- Backend API: https://evently-backend-ikee.onrender.com
- Health check: https://evently-backend-ikee.onrender.com/api/health

**Deployment verification (December 2026):**
- The two checked-in Prisma migrations were successfully applied to the hosted PostgreSQL database using `prisma migrate deploy`.
- The backend service started successfully after the migration deployment.
- Production user registration and login were subsequently tested successfully.
- These checks confirm the database schema and basic authentication flow; they do not certify every feature or payment workflow.

Hosted services and individual workflows may change. Verify the live deployment rather than assuming every feature is operational.

## Payment integration

Evently supports a demo payment workflow for development and demonstration.

A Daraja STK Push and webhook adapter is present in the project, but real payment processing requires valid provider credentials, a reachable callback URL, and end-to-end verification. Do not treat the demo workflow as a live payment integration.

## Security notes

- Never commit `.env` files, passwords, API keys, database credentials, SMTP credentials, or private tokens.
- Use strong, unique secrets for JWT signing and QR verification.
- Do not use development fallback secrets in a public deployment.
- Keep database credentials private and restrict database network access to trusted IP ranges. The current Render PostgreSQL inbound rule allows `0.0.0.0/0` (all IPv4 addresses); replace it with a narrow allowlist when external administration is no longer needed.
- Do not expose password-reset tokens or authentication secrets in logs or screenshots.
- Use HTTPS for public deployments.
- Review database migrations and back up important data before changing a hosted schema.
- Rotate any credential that has been exposed.

## License

This project was developed for academic purposes. No separate open-source license has been specified in this repository.