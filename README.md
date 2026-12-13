# Smart Event Ticketing Portal — Phase 1

Phase 1 sets up the React client, Express API, PostgreSQL database and Prisma data model.

## Requirements
- Node.js 20 LTS or newer
- npm
- Docker Desktop (for the included PostgreSQL container), OR PostgreSQL 16 installed locally

## Install
From this project folder:

```bash
npm install
npm install --prefix server
npm install --prefix client
```

Copy `server/.env.example` to `server/.env`.

The included Docker Compose database uses:
- Database: `smart_event_ticketing`
- User: `event_user`
- Password: `event_password`
- Port: `5432`

These credentials are for local development only. Never use them in production.

## Start PostgreSQL
```bash
docker compose up -d db
```

Wait until the database is healthy.

## Create database tables
```bash
npm run db:migrate --prefix server
```

When prompted for a migration name, enter `init`.

## Run the app
Open two terminals, or run from the root:

```bash
npm run dev
```

- Frontend: http://localhost:5173
- API health check: http://localhost:3000/api/health
- Prisma Studio: `npm run db:studio --prefix server`

## Test Phase 1
1. Open http://localhost:3000/api/health. Expect JSON with `"status": "ok"` and `"database": "connected"`.
2. Open http://localhost:5173. You should see the Phase 1 setup page.
3. Run `npm run db:studio --prefix server` and inspect the created tables.

## Stop
```bash
docker compose down
```

To also delete the local database volume (THIS DELETES ALL LOCAL DATABASE DATA):
```bash
docker compose down -v
```

## Notes
- Payment confirmation, ticket issuance, QR scanning, authentication and feedback workflows are intentionally not implemented in Phase 1. They are subsequent phases.
- The schema is a foundation for the requirements; migrations should be reviewed and committed to Git.
- The example database password is only for a local development environment.
- The requirements document names M-Pesa Daraja and a card gateway sandbox. Daraja is a Kenya-focused payment service; confirm the payment provider and currency with your project team before production deployment in Ethiopia.
