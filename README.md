Evently — Smart Event Ticketing, Attendance Verification & Feedback Portal

Evently is a web-based event management and ticketing platform designed to simplify event discovery, registration, ticket purchasing, attendance verification, and post-event feedback.

The platform provides event organizers with tools to manage events, monitor ticket sales, verify attendees using QR codes, and communicate important event updates. It also provides attendees with a convenient way to discover events, purchase tickets, manage bookings, and share feedback.

Evently uses role-based access control to provide separate functionality for attendees, organizers, gate staff, and administrators.

Features

1. Authentication and User Management

User registration and login.

Secure password hashing using bcrypt.

Password reset through email.

JWT-based authentication.

Role-based access control (RBAC).

Separate permissions for attendees, organizers, gate staff, and administrators.

2. Event Management

Create, edit, publish, and cancel events.

Manage event descriptions, dates, venues, and ticket types.

Support multiple ticket categories with different prices and quantities.

Monitor event information through organizer dashboards.

Notify registered attendees about event updates and cancellations.

3. Ticket Management

Purchase event tickets through the demo payment environment.

Generate unique tickets with QR codes.

Support ticket transfers between attendees.

Support ticket cancellation and refund workflows.

Prevent duplicate ticket issuance during payment processing.

Track ticket status and availability.

4. QR Code Attendance Verification

Generate QR codes for issued tickets.

Verify tickets using QR codes.

Protect QR data using HMAC signatures.

Allow authorized gate staff to verify attendee tickets.

Maintain check-in records.

Detect invalid, transferred, refunded, and already-used tickets.

Support offline ticket scanning and synchronization functionality.

5. Feedback Management

Send feedback invitations to eligible attendees.

Allow attendees to rate events and submit comments.

Prevent duplicate feedback submissions.

Validate feedback ownership and eligibility.

Provide organizers with feedback summaries and statistics.

6. Reporting and Dashboards

Export attendee information to CSV.

View event and ticket-related information through application dashboards.

Monitor ticket sales and revenue.

Track attendance and check-in statistics.

Review attendee feedback.

Technology Stack

Component

Technology

Frontend

React, Vite, JavaScript

Backend

Node.js, Express.js

Database

PostgreSQL 16

ORM

Prisma 6

Authentication

JWT and bcrypt

QR Verification

QR codes and HMAC signatures

Email

SMTP

Testing

Node.js test runner and custom benchmark

Payment

Demo payment environment; Daraja adapter implemented

User Roles

Role

Main Responsibilities

Attendee

Discover events, purchase tickets, manage tickets, transfer tickets, and submit feedback.

Organizer

Create and manage events, monitor ticket sales, view attendance, and review feedback.

Gate Staff

Scan and verify tickets and manage event check-ins.

Administrator

Manage and oversee platform operations.

Requirements

Before running the application, make sure you have:

Node.js 20 LTS or newer.

npm.

PostgreSQL 16.

A modern web browser.

SMTP configuration for email functionality.

Installation

1. Clone or Download the Project

Clone the repository:

git clone <repository-url>

Navigate to the project directory:

cd smart-event-ticketing-phase1

2. Install Dependencies

Install the root dependencies:

npm install

Install backend dependencies:

npm install --prefix server

Install frontend dependencies:

npm install --prefix client

3. Configure Environment Variables

Create your backend environment file:

Copy server/.env.example to server/.env.

Configure your PostgreSQL connection string.

Configure the required JWT and application settings.

Configure SMTP settings if you want to test email functionality.

Add payment-related credentials only if you intend to configure the corresponding payment integration.

Important: Never commit .env files, passwords, API keys, SMTP credentials, database credentials, or other secrets to Git.

Database Setup

Ensure PostgreSQL 16 is installed and running.

The local development database configuration used during development is:

Setting

Value

Database

smart_event_ticketing

User

event_user

Port

5432

Configure the correct database connection string in server/.env.

Run Prisma migrations:

npm run db:migrate --prefix server

Generate the Prisma Client if necessary:

npm run db:generate --prefix server

Note: Run database migrations only when setting up or intentionally updating your development database. Do not run migrations against an existing database without reviewing the migration and backing up important data.

Running the Application

Evently requires the backend and frontend to run in separate terminals.

1. Start the Backend

From the project root:

npm run dev --prefix server

The backend runs at:

http://localhost:3000

2. Start the Frontend

Open another terminal and run:

npm run dev --prefix client

The frontend runs at:

http://localhost:5173

3. Application URLs

Service

URL

Frontend

http://localhost:5173

Backend API

http://localhost:3000

API Health Check

http://localhost:3000/api/health

4. Prisma Studio

To inspect database records using Prisma Studio:

npm run db:studio --prefix server

Testing

1. Backend Automated Tests

Run the backend test suite:

npm test --prefix server

The automated tests cover:

QR code generation and signature verification.

Detection of invalid or tampered QR tokens.

Promotional discount calculations.

Feedback rating validation.

Feedback ticket access authorization.

Feedback route authorization.

Database reconnect retry behavior for transient connection errors.

Latest recorded result: 7 tests passed, 0 failed.

2. Frontend Production Build

Build the frontend:

npm run build --prefix client

The production build completed successfully during the latest local verification.

The build uses code splitting to load the gate scanner separately rather than including it in the initial application bundle.

3. Performance Benchmark

Run the benchmark from the project root:

node server/tests/benchmark.js

The benchmark performs read-only health and event API requests and measures request latency, including a 50-request concurrent burst.

Important: This benchmark is not a full 500-user load test and does not establish that NFR-03 has been satisfied.

4. Manual Browser Testing

The application has also undergone manual browser testing covering:

Event discovery and search.

User registration, login, and logout.

Role-based page access.

Ticket purchasing using the demo payment environment.

QR ticket generation and verification.

Duplicate check-in prevention.

Ticket transfers.

Ticket cancellation and refund workflow.

Feedback submission and duplicate prevention.

CSV export.

Responsive layouts on desktop, tablet, and mobile screen sizes.

Payment Integration

Evently currently supports a demo payment environment for development and demonstration.

A Daraja STK Push and webhook adapter has been implemented, but live payment credentials have not been configured or verified.

Therefore, real payment processing is not claimed to be operational.

Current Verification Status

Area

Latest Status

Backend automated tests

7 passed, 0 failed

Frontend production build

Successful

Main frontend bundle

Approximately 241 KB

Gate scanner lazy-loaded chunk

Approximately 344 KB

Event discovery and search

Manually tested

Authentication and role access

Manually tested

Ticket purchasing

Demo workflow tested

QR verification

Manually tested

Duplicate check-in prevention

Manually tested

Ticket transfer

Manually tested

Cancellation and refund workflow

Manually tested

Feedback management

Manually tested

CSV export

Manually tested

Physical camera QR scanning

Manually tested

Offline synchronization

Manually tested

Direct API security probes

Manually tested

Full 500-user load test

Manually tested

Verification results describe development testing and do not constitute a production security or performance certification.

Project Scope

This version of Evently is intended for local development, testing, and university project demonstration.

It is not presented as a production-deployed payment platform. External payment credentials, production hosting, and additional performance, security, and usability verification remain outstanding.

Security Notes

Use strong secrets and passwords in local configuration.

Never commit .env files or sensitive credentials.

Do not use example development credentials in production.

Keep database access restricted.

Do not expose password reset tokens or authentication secrets.

Use HTTPS and production-grade security configuration before public deployment.

Review database migrations and back up important data before applying schema changes.

License

This project was developed for academic purposes.

Add an appropriate open-source license and contributor information if required by the project team.