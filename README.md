# GeoIntel

GeoIntel is a geospatial workspace built with Next.js, NestJS, and PostgreSQL with PostGIS. Upload locations and areas, check spatial relationships, and compare proposed point moves before exporting the result.

## Run locally

You’ll need Node.js 24.7 or later, pnpm 10.33.2, and a dedicated PostgreSQL database with PostGIS installed and enabled. For a fresh database, follow the [PostGIS setup guide](docs/DATABASE.md#local-setup).

```sh
cp -n .env.example .env
openssl rand -hex 32
```

In `.env`, set `DATABASE_URL` to the GeoIntel database and use the generated value for `JWT_SECRET`. For a local database on port 5433, use `postgresql://geointel:PASSWORD@127.0.0.1:5433/geointel`. URL-encode special characters in the password. Keep `APP_ORIGIN=http://localhost:3000` when using the default web port.

```sh
pnpm install --frozen-lockfile
pnpm db:migrate
```

Run each command in its own terminal from the repository root:

```sh
pnpm dev:api
pnpm dev:web
```

Open [GeoIntel](http://localhost:3000). The [health check](http://localhost:3000/api/health) should report that PostgreSQL is connected and PostGIS is available. If you change the API port, update both `API_PORT` and `API_INTERNAL_URL`.

## Deploy online

Follow the [free deployment guide](docs/DEPLOYMENT.md) for Vercel, Render, and Neon.

## Try the demo

1. **Set up your workspace.** Create an account and an enterprise. To join an existing enterprise, ask an owner or admin to add your registered email in **Enterprise Management → Members**, then select **Check for access** on the setup page.
2. **Upload layers.** On **Datasets**, upload the [synthetic sample files](sample-data/README.md). Click a map feature to inspect its properties.
3. **Run an intersection.** On **Spatial Analysis**, choose `solar-sites.csv` as the source and `reference-areas.geojson` as the reference. You should see **2 of 3** sites match. Click a result name to zoom to it. Start another session to save or discard the run.
4. **Test a move.** On **Scenarios**, create a scenario from `solar-sites.csv`. Select **Demo Solar North**, set longitude to `76.755` and latitude to `30.748`, and save the location. Compare against `reference-areas.geojson` with Intersection. Expect **2 original matches and 1 proposed match**.
5. **Export.** Download the proposed CSV or GeoJSON. It should contain all three sites, with only Demo Solar North moved.

## Verify changes

```sh
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

`pnpm test` checks parsing and CSV/KML export without a database. To run the API workflow against a dedicated PostGIS test database, supply its connection URL explicitly:

```sh
GEOINTEL_TEST_DATABASE_URL='postgresql://USER:PASSWORD@127.0.0.1:5433/geointel_test' pnpm test:integration
```

The integration test starts its own API, applies migrations to the supplied database, and cleans up the accounts and enterprises it creates.

## Project map

- `apps/web` contains the dashboard and map.
- `apps/api` contains the API, migrations, and tests.
- [Architecture](docs/ARCHITECTURE.md) explains the app structure.
- [Module guides](docs/modules/README.md) cover accounts, datasets, analysis, and scenarios.

Use **Coordinate Builder** to draw an asset, line, or area and save it for your enterprise. Send saved sites to Spatial Analysis, download a match report, or export the sites as CSV or KML. See the [Coordinate Builder guide](docs/modules/coordinate-builder.md).
