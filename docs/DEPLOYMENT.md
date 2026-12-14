# Deploy GeoIntel for free

Use **Vercel Hobby** for Next.js, **Render Free** for the NestJS API, and **Neon Free** for PostgreSQL with PostGIS. This setup suits a personal portfolio demo. [Vercel Hobby terms](https://vercel.com/legal/terms) · [Render Free](https://render.com/docs/free) · [Neon Free pricing](https://neon.com/pricing)

## 1. Prepare the repository

In [`apps/api/src/config.ts`](../apps/api/src/config.ts), replace the existing port setting with this:

```ts
const rawPort = process.env.PORT ?? process.env.API_PORT ?? "4000";
```

In [`apps/api/src/main.ts`](../apps/api/src/main.ts), replace the existing `app.listen` call:

```ts
await app.listen(appConfig.port, process.env.API_HOST ?? "127.0.0.1");
```

Render will supply `PORT`. Set `API_HOST=0.0.0.0` on Render. Local development keeps the loopback default. [Render port binding](https://render.com/docs/web-services#port-binding)

From the repo root, check that the app builds:

```sh
pnpm install --frozen-lockfile
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

Commit and push the app folders, root workspace files, and lockfile to the GitHub branch you plan to deploy. Review the staged files with `git diff --cached --name-only`. Keep your local `.env` out of Git.

## 2. Create the Neon database

Create a Free Neon project. In **Connect**, choose a **direct** connection string for its database. Copy the full URL with its SSL options for Render's `DATABASE_URL`. The API startup command in step 4 runs the project's migrations, including `CREATE EXTENSION IF NOT EXISTS postgis`. A new cloud database starts with an empty GeoIntel workspace. [Neon connection guide](https://neon.com/docs/connect/connect-from-any-app) · [PostGIS on Neon](https://neon.com/docs/extensions/postgis)

## 3. Create the Vercel project

Import the GitHub repo into a personal Vercel Hobby project. Set **Framework Preset** to **Next.js**, **Root Directory** to `apps/web`, and **Node.js Version** to **24.x**. Keep the default install and build commands and enable access to files outside the root directory so Vercel can use the workspace files. [Vercel monorepo setup](https://vercel.com/docs/monorepos/monorepo-faq) · [Vercel Node.js versions](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions)

Deploy once and copy the **production** domain, such as `https://geointel-example.vercel.app`. Use it for `APP_ORIGIN` in step 4. You'll connect the frontend to the API in step 5.

## 4. Deploy the API to Render

Create a **Free Web Service** from the same GitHub repo. Use the **Node** runtime, leave **Root Directory** blank to build from the repo root, and set the health check path to `/api/health`. [Render Web Services](https://render.com/docs/web-services)

| Setting | Value |
| --- | --- |
| Build command | `corepack enable && pnpm install --frozen-lockfile --prod=false && pnpm --filter @geointel/api build` |
| Start command | `node apps/api/scripts/migrate.mjs && node apps/api/dist/main.js` |
| `NODE_VERSION` | `24.14.1`, or a newer Node 24 release |
| `API_HOST` | `0.0.0.0` |
| `DATABASE_URL` | Direct Neon URL from step 2 |
| `APP_ORIGIN` | Exact Vercel production origin, such as `https://geointel-example.vercel.app` |
| `JWT_SECRET` | Generate a dedicated value with `openssl rand -hex 32` |

The start command applies pending migrations before the API listens. In the Render logs, confirm the migrations complete, then open `https://<your-api>.onrender.com/api/health`. Expect `status: ok`, `database: connected`, and `postgis: available`. [Render Node version settings](https://render.com/docs/node-version)

### Enable BullMQ

Create a **Free Key Value** instance in the same Render region as the API and choose the `noeviction` memory policy. Set the API's `REDIS_URL` to its internal connection URL, then redeploy. The API runs the worker in the same web service. Use `/api/live` for a lightweight uptime check and `/api/health` when you want to verify PostGIS. The worker can resume unfinished runs from PostGIS after Redis reconnects or Render wakes up. [Render Key Value](https://render.com/docs/key-value) · [Render Free limits](https://render.com/docs/free)

## 5. Connect the frontend

In Vercel's **Production** environment variables, set `API_INTERNAL_URL` to the Render service origin, such as `https://geointel-api-example.onrender.com`, with no trailing `/api`. Redeploy production. The existing Next.js rewrite sends browser requests from `/api/*` to Render while keeping the browser on the Vercel domain for login cookies. Keep `DATABASE_URL` and `JWT_SECRET` in Render. [Vercel environment variables](https://vercel.com/docs/environment-variables) · [Vercel rewrites](https://vercel.com/docs/rewrites)

If you use a custom domain later, update Render's `APP_ORIGIN` to that origin and use that URL to sign in. For optional satellite imagery, follow the [Coordinate Builder setup](modules/coordinate-builder.md).

## 6. Verify the live demo

1. Open `https://<your-web>.vercel.app/api/health` and confirm it returns the same health response as Render.
2. On the production website, create a demo account and enterprise. Sign out and back in to verify the login cookies.
3. Upload [candidate-sites.geojson](../sample-data/spatial-stress-test/candidate-sites.geojson) as a regular dataset. Upload [flood-zones.geojson](../sample-data/spatial-stress-test/flood-zones.geojson) as a reference layer. Use a source label such as **GeoIntel synthetic demo** and the date you prepared the demo data.
4. Select those datasets in Spatial Analysis. Expect **200 of 1,440** intersections and **320 of 1,440** proximity matches at **250 m**. Download the CSV report.

If the API has been idle for 15 minutes, Render can take about a minute to wake it. Before an interview, wait for the Render health URL to return JSON, then open the Vercel app. [Render cold starts](https://render.com/docs/free#spinning-down-on-idle)

| Symptom | Check |
| --- | --- |
| Render says it found no open port | Verify the API reads `PORT`, uses `API_HOST=0.0.0.0`, and finishes migrations. |
| Render health works but Vercel health fails | Check `API_INTERNAL_URL` and redeploy Vercel after changing it. |
| Sign-up or login returns `403 Untrusted request origin` | Set Render's `APP_ORIGIN` to the exact HTTPS origin in your browser and use the production URL. |
| Migrations fail or PostGIS is unavailable | Check the direct Neon URL, its SSL options, and the migration logs. |
