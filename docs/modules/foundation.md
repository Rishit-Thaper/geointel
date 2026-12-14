# Foundation module

## Purpose and responsibilities

Phase 1 establishes the web process, API process, database migration command, and a health check. No accounts or geographic features are implemented yet.

## Important files

- `apps/web/app/page.tsx`: initial page.
- `apps/web/app/status.tsx`: calls the health endpoint in the browser.
- `apps/web/next.config.ts`: proxies `/api/*` to NestJS.
- `apps/api/src/main.ts`: starts the API with the `/api` prefix.
- `apps/api/src/health.controller.ts`: returns health status.
- `apps/api/src/database.service.ts`: checks database and PostGIS availability.
- `apps/api/scripts/migrate.mjs` and `apps/api/migrations/`: apply ordered SQL migrations.

## Request and data flow

The browser requests `/api/health` from Next.js. Next.js forwards the request to NestJS. NestJS queries PostgreSQL's extension catalog. It returns `200` with `status: ok` when PostGIS exists, or `503` when the database or extension is unavailable.

## Permissions and database

The health route is public; it contains no credentials or database details. The migration command requires a dedicated database user with permission to enable PostGIS. `schema_migrations` records completed migrations.

## Failure cases and verification

The API refuses to start when `DATABASE_URL` is absent or `API_PORT` is invalid. The health route reports `503` if the database is down or PostGIS has not been enabled. Run `pnpm lint`, `pnpm typecheck`, and `pnpm build`; then follow the README to run both apps and check the health route.

## Limitations

No feature modules, authentication, or spatial datasets exist in Phase 1. A running PostgreSQL instance with PostGIS is needed to verify the successful health path and migration.
