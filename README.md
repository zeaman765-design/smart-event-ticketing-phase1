# Evently — Smart Event Ticketing, Attendance Verification & Feedback Portal

Evently is a web-based event management and ticketing platform designed to simplify event registration, ticket purchasing, attendance verification, and post-event feedback.

The system provides event organizers with tools to manage events, monitor ticket sales, verify attendees using QR codes, and communicate important event updates.

## Features

### Authentication and User Management

- User registration and login.
- Password hashing using bcrypt.
- Password reset through email.
- Role-based access control (RBAC).
- Separate permissions for attendees, organizers, gate staff, and administrators.

### Event Management

- Create, edit, publish, and cancel events.
- Manage event descriptions, dates, venues, and ticket types.
- Support different ticket prices and quantities.
- Notify registered attendees about event updates and cancellations.

### Ticket Management

- Purchase event tickets using the demo payment environment.
- Generate unique tickets with QR codes.
- Support ticket transfers.
- Support ticket cancellation and refund workflow.
- Prevent duplicate ticket issuance during payment processing.

### QR Code Attendance Verification

- Verify tickets using QR codes.
- Protect QR data using HMAC signatures.
- Support attendance verification by gate staff.
- Maintain check-in records.
- Support offline scanning with synchronization functionality.

### Feedback Management

- Send feedback invitations to eligible attendees.
- Allow attendees to rate events and submit comments.
- Prevent duplicate feedback submissions.
- Provide feedback access and ownership validation.

### Reporting

- Export attendee information to CSV.
- View event and ticket-related information through the application dashboard.

## Technology Stack

| Component       | Technology                                           |
| --------------- | ---------------------------------------------------- |
| Frontend        | React, Vite, JavaScript                              |
| Backend         | Node.js, Express.js                                  |
| Database        | PostgreSQL 16                                        |
| ORM             | Prisma 6                                             |
| Authentication  | JWT and bcrypt                                       |
| QR Verification | QR codes and HMAC signatures                         |
| Email           | SMTP                                                 |
| Testing         | Node.js test runner and custom benchmark             |
| Payment         | Demo payment environment; Daraja adapter implemented |

## Requirements

- Node.js 20 LTS or newer.
- npm.
- PostgreSQL 16.
- A web browser.
- SMTP configuration for email functionality.

## Installation

Clone or download the project and open its root directory.

Install the dependencies:

```bash
npm install
npm install --prefix server
npm install --prefix client
```

Create your environment configuration:

1. Copy `server/.env.example` to `server/.env`.
2. Configure the PostgreSQL connection string.
3. Configure the required JWT and application settings.
4. Configure SMTP settings if you want to test email functionality.

**Important:** Never commit `.env` files, passwords, API keys, SMTP credentials, or other secrets to Git.

## Database Setup

Ensure PostgreSQL 16 is running.

The local development database configuration used during development is:

- Database: `smart_event_ticketing`
- User: `event_user`
- Port: `5432`

Set the correct database connection in `server/.env`.

Run the Prisma migrations:

```bash
npm run db:migrate --prefix server
```

Generate the Prisma Client if necessary:

```bash
npm run db:generate --prefix server
```

## Running the Application

Start the backend from the `server` directory:

```bash
npm run dev
```

Start the frontend from the `client` directory in another terminal:

```bash
npm run dev
```

Application URLs:

- Frontend: [http://localhost:5173](http://localhost:5173)
- Backend API: [http://localhost:3000](http://localhost:3000)
- API health check: [http://localhost:3000/api/health](http://localhost:3000/api/health)

Prisma Studio:

```bash
npm run db:studio --prefix server
```

## Testing

### Backend Tests

Run from the project root:

```bash
npm test --prefix server
```

The current automated backend test suite covers:

- QR code generation and signature verification.
- Detection of invalid or tampered QR tokens.
- Promotional discount calculations.
- Feedback rating validation.
- Feedback ticket access authorization.
- Feedback route authorization.

Latest recorded result: **6 tests passed, 0 failed.**

### Frontend Production Build

Run:

```bash
npm run build --prefix client
```

The frontend production build completed successfully during the latest verification.

### Performance Benchmark

Run from the project root:

```bash
node server/tests/benchmark.js
```

The benchmark performs read-only health and event API requests and measures request latency, including a 50-request concurrent burst.

**Important:** This benchmark is not a full 500-user load test and does not establish that NFR-03 has been satisfied.

## Payment Integration

Evently currently supports a demo payment environment for development and demonstration.

A Daraja STK Push and webhook adapter has been implemented, but live payment credentials have not been configured or verified.

Real payment processing is therefore not claimed as operational.

## Current Verification Status

The following functionality has been tested during development:

- Password reset through email.
- Feedback invitation and submission.
- Duplicate feedback prevention.
- Event update notifications.
- Event cancellation notifications.
- Backend automated tests.
- Frontend production build.
- Basic API performance benchmark.

## Project Scope

This version is intended for local development, testing, and university project demonstration.

It is not presented as a production-deployed payment platform. External payment credentials, production hosting, and additional performance and usability verification remain outstanding.

## Security Notes

- Use strong secrets and passwords in local configuration.
- Never commit `.env` files.
- Do not use example development credentials in production.
- Keep database access restricted.
- Do not expose password reset tokens or authentication secrets.
- Use HTTPS and production-grade security configuration before any public deployment.

## License

This project was developed for academic purposes. Add the appropriate license and contributor information if required by the project team.
