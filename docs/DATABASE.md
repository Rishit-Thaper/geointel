# Database

GeoIntel needs a dedicated `geointel` PostgreSQL database with PostGIS installed on the host. `DATABASE_URL` in the root `.env` selects that database. The app does not create or modify other databases.

`pnpm db:migrate` applies numbered SQL files from `apps/api/migrations/` in filename order. It records applied filenames in `schema_migrations` and runs under a transaction and advisory lock. Migration 001 enables PostGIS. Migration 002 creates accounts, refresh families and token hashes, enterprises, and enterprise memberships. Migration 003 creates `datasets` and `features`. A dataset belongs to one enterprise. Features have ordered records, JSON properties, and a geometry with SRID 4326. A geometry GiST index supports intersection. Migration 004 adds a geography GiST index for proximity in metres. Scenario tables are planned.

`GET /api/health` checks that PostgreSQL is reachable and the `postgis` extension is enabled. It returns HTTP 503 when either check fails.

Migration 005 adds `enterprises.deleted_at`. A deleted enterprise is hidden from the dashboard and blocked by the enterprise access check. Its membership and dataset rows are retained.

Migration 006 adds `analysis_sessions`. Each saved session belongs to an enterprise and stores a name, creation date, and the computed inputs and results. Temporary analysis runs do not write to this table.

Migration 007 adds `scenarios` and `scenario_moves`. Each scenario references one base dataset. Each move overrides one point in that dataset. Original geometries stay in `features`.

## Local setup

Use a dedicated local database named `geointel`. If your server already has PostGIS, skip the package installation. For macOS with Homebrew, PostgreSQL 18 is supported by the [PostGIS formula](https://formulae.brew.sh/formula/postgis). The following starts a separate local PostgreSQL 18 instance on port 5433, useful when another instance is using 5432.

```sh
brew install postgresql@18 postgis
pgbin="$(brew --prefix postgresql@18)/bin"
pgdata18="$(brew --prefix)/var/postgresql@18"
"$pgbin/pg_ctl" -D "$pgdata18" -l "$pgdata18/geointel.log" -o '-p 5433 -h 127.0.0.1' -w start
```

Connect as the database administrator in pgAdmin. Under **Login/Group Roles**, create a `geointel` role with a password and **Can login** enabled. Under **Databases**, create `geointel` with that role as owner. In the new database’s Query Tool, run:

```sql
CREATE EXTENSION IF NOT EXISTS postgis;
```

The same setup can be done from a terminal on a fresh Homebrew cluster where your macOS user is the database administrator:

```sh
"$pgbin/createuser" -h 127.0.0.1 -p 5433 --pwprompt geointel
"$pgbin/createdb" -h 127.0.0.1 -p 5433 --owner=geointel geointel
"$pgbin/psql" -h 127.0.0.1 -p 5433 -d geointel -c 'CREATE EXTENSION IF NOT EXISTS postgis;'
```

Set `DATABASE_URL` in the root `.env` using that role and port. Follow the [README](../README.md#run-locally) to migrate and start the apps.

### Common errors

| Error | Check |
| --- | --- |
| Connection refused | Check that PostgreSQL is started and the connection URL points to the listening port. |
| Role does not exist | Create the login role on the server and port in the connection URL. Roles are local to each server instance. |
| PostGIS extension is not available | Run `SHOW server_version;` and check that PostGIS is installed for that server version. |
| Permission denied creating PostGIS | Enable the extension in the GeoIntel database with an administrator before migrating as the app role. |
| Untrusted request origin | Use the exact browser URL configured as `APP_ORIGIN`, including the host and port. |
