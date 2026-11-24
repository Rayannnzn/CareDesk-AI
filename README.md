# CareDesk AI

AI receptionist and clinic operations platform. The requirements are in [`PRD-MVP.md`](PRD-MVP.md).

## Run locally

```bash
npm install
cp .env.example .env   # then fill in the values
npx prisma migrate deploy
npm run db:seed        # first admin and a demo clinic with fake data
npm run dev
```

Open http://localhost:3000 and log in with `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD` from `.env`.

Use a database with fake data only until the HIPAA agreements are signed.

## Checks

```bash
npm run check       # Biome lint and format
npm run typecheck
npm test            # runs against the database in .env and cleans up after itself
npm run build
```

## Background jobs

Calendar updates and confirmation texts are jobs stored in the database. They run right after the request that creates them. `GET /api/cron/jobs` runs any that are due, retries failures, and picks up changes clinic staff made in their calendars. In production, call it every minute with `Authorization: Bearer <CRON_SECRET>`.

To run due jobs once without the web server:

```bash
npm run jobs
```

## External services

| Service | State | Where it plugs in |
|---|---|---|
| Retell AI | Built and tested with signed sample requests. Needs `RETELL_API_KEY` and an agent: see [`docs/retell-agent.md`](docs/retell-agent.md). | `src/server/retell/` |
| Google Calendar | Not connected yet. An in-memory stand-in is used. | `getCalendarProvider()` in `src/server/providers/index.ts` |
| SMS | Not connected yet. The stand-in records each message and sends nothing. | `getSmsProvider()` in `src/server/providers/index.ts` |

## Where things are

- `src/app/(main)/dashboard/<screen>/`: one folder per screen.
- `src/app/api/`: login, Retell endpoints, and the job runner.
- `src/server/`: business logic. Clinic-owned tables are read only through `forClinic()` in `src/server/clinic-scope.ts`.
- `prisma/`: schema, migrations, and the seed script.

The UI started from the [Studio Admin](https://github.com/arhamkhnz/next-shadcn-admin-dashboard) template (MIT, see `LICENSE-template`).
