import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:net";
import test from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { Client } from "pg";

const databaseUrl = process.env.GEOINTEL_TEST_DATABASE_URL;
const redisUrl = process.env.GEOINTEL_TEST_REDIS_URL;
if (!databaseUrl)
  throw new Error(
    "Set GEOINTEL_TEST_DATABASE_URL to a dedicated PostGIS test database.",
  );

async function freePort() {
  const server = createServer();
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const { port } = server.address();
  server.close();
  await once(server, "close");
  return port;
}

function json(data) {
  return {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  };
}

function session(origin) {
  const cookies = new Map();
  return {
    token: (name) => cookies.get(name),
    async request(path, expected, init = {}) {
      const headers = new Headers(init.headers);
      if (!headers.has("origin")) headers.set("origin", origin);
      if (!headers.has("cookie")) {
        headers.set(
          "cookie",
          [...cookies].map(([key, value]) => `${key}=${value}`).join("; "),
        );
      }
      const response = await fetch(`${origin}/api${path}`, {
        ...init,
        headers,
        signal: AbortSignal.timeout(10000),
      });
      for (const header of response.headers.getSetCookie()) {
        const [pair] = header.split(";");
        const [name, value] = pair.split("=");
        if (value) cookies.set(name, value);
        else cookies.delete(name);
      }
      const text = await response.text();
      assert.equal(
        response.status,
        expected,
        `${init.method ?? "GET"} ${path}: ${text.slice(0, 300)}`,
      );
      return (
        text &&
        (response.headers.get("content-type")?.includes("json")
          ? JSON.parse(text)
          : text)
      );
    },
  };
}

test("GeoIntel API workflow and enterprise isolation", {
  timeout: 60000,
}, async (t) => {
  const port = await freePort();
  const origin = `http://127.0.0.1:${port}`;
  const env = {
    ...process.env,
    DATABASE_URL: databaseUrl,
    API_PORT: String(port),
    APP_ORIGIN: origin,
    JWT_SECRET: randomBytes(32).toString("hex"),
    REDIS_URL: redisUrl ?? "",
    REDIS_PREFIX: `geointel-test-${randomUUID()}`,
  };

  execFileSync(process.execPath, ["scripts/migrate.mjs"], {
    env,
    stdio: "pipe",
  });
  const api = spawn(process.execPath, ["dist/main.js"], {
    env,
    stdio: ["ignore", "pipe", "pipe"],
  });
  let serverLog = "";
  for (const stream of [api.stdout, api.stderr])
    stream.on("data", (chunk) => {
      serverLog = (serverLog + chunk).slice(-3000);
    });
  const exited = once(api, "exit");
  const ids = { accounts: [], enterprises: [] };

  t.after(async () => {
    if (api.exitCode === null && api.signalCode === null) api.kill();
    await exited;
    const db = new Client({ connectionString: databaseUrl });
    await db.connect();
    try {
      await db.query("DELETE FROM enterprises WHERE id = ANY($1::uuid[])", [
        ids.enterprises,
      ]);
      await db.query("DELETE FROM accounts WHERE id = ANY($1::uuid[])", [
        ids.accounts,
      ]);
    } finally {
      await db.end();
    }
  });

  const deadline = Date.now() + 10000;
  const checkHealth = () =>
    fetch(`${origin}/api/health`, { signal: AbortSignal.timeout(1500) }).catch(
      () => null,
    );
  let health;
  while (Date.now() < deadline && api.exitCode === null) {
    health = await checkHealth();
    if (health?.ok) break;
    await delay(100);
  }
  assert(health?.ok, `API failed its PostGIS health check: ${serverLog}`);

  const suffix = randomUUID();
  const owner = session(origin);
  const other = session(origin);
  const ownerEmail = `owner-${suffix}@example.test`;
  const otherEmail = `member-${suffix}@example.test`;
  const password = randomBytes(18).toString("hex");
  let enterprise;
  let outsideEnterprise;
  let datasetsPath;
  let source;
  let reference;
  let baseFeatures;
  let scenarioPath;
  const credentials = (name, email) => ({ name, email, password });

  await t.test(
    "signup, rotating refresh tokens, and membership permissions",
    async () => {
      for (const [account, email] of [
        [owner, ownerEmail],
        [other, otherEmail],
      ]) {
        ids.accounts.push(
          (
            await account.request(
              "/auth/signup",
              201,
              json(credentials("Test user", email)),
            )
          ).id,
        );
        await account.request("/auth/login", 204, json({ email, password }));
      }
      const previous = owner.token("geo_refresh");
      await owner.request("/auth/refresh", 204, { method: "POST" });
      assert(previous && previous !== owner.token("geo_refresh"));
      // Replay on a separate login so revocation does not invalidate the owner session used below.
      const replay = session(origin);
      await replay.request(
        "/auth/login",
        204,
        json({ email: ownerEmail, password }),
      );
      const consumed = replay.token("geo_refresh");
      await replay.request("/auth/refresh", 204, { method: "POST" });
      await replay.request("/auth/refresh", 401, {
        method: "POST",
        headers: { Cookie: `geo_refresh=${consumed}` },
      });
      await replay.request("/auth/refresh", 401, { method: "POST" });

      enterprise = await owner.request(
        "/enterprises",
        201,
        json({ name: "Test workspace" }),
      );
      outsideEnterprise = await other.request(
        "/enterprises",
        201,
        json({ name: "Second workspace" }),
      );
      ids.enterprises.push(enterprise.id, outsideEnterprise.id);
      const members = `/enterprises/${enterprise.id}/members`;
      await other.request(members, 404);
      await owner.request(
        members,
        204,
        json({ email: otherEmail, role: "member" }),
      );
      assert.equal((await other.request("/enterprises", 200)).length, 2);
      await other.request(
        members,
        403,
        json({ email: ownerEmail, role: "member" }),
      );
      await owner.request(`${members}/${ids.accounts[1]}`, 204, {
        method: "DELETE",
      });
      await other.request(members, 404);
    },
  );

  function upload(name, content) {
    const form = new FormData();
    form.append("file", new File([content], name, { type: "text/plain" }));
    return { method: "POST", body: form };
  }

  await t.test(
    "imports, intersection and proximity, and opt-in saved analysis",
    async () => {
      datasetsPath = `/enterprises/${enterprise.id}/datasets`;
      source = await owner.request(
        datasetsPath,
        201,
        upload(
          "sites.csv",
          'name,longitude,latitude\n"North, Site",0,0\nSouth Site,0.03,0\n',
        ),
      );
      const polygon = {
        type: "FeatureCollection",
        features: [
          {
            type: "Feature",
            properties: { name: "Test boundary" },
            geometry: {
              type: "Polygon",
              coordinates: [
                [
                  [0, 0],
                  [0.004, 0],
                  [0.004, 0.004],
                  [0, 0.004],
                  [0, 0],
                ],
              ],
            },
          },
        ],
      };
      const referenceUpload = upload(
        "boundary.geojson",
        JSON.stringify(polygon),
      );
      referenceUpload.body.append("category", "flood");
      referenceUpload.body.append("dataSource", "Synthetic flood dataset");
      referenceUpload.body.append("dataUpdatedOn", "2026-02-30");
      await owner.request(
        `${datasetsPath}/reference-layers`,
        400,
        referenceUpload,
      );
      referenceUpload.body.set("dataUpdatedOn", "2026-02-28");
      reference = await owner.request(
        `${datasetsPath}/reference-layers`,
        201,
        referenceUpload,
      );
      const referenceMetadata = {
        reference_category: "flood",
        data_source: "Synthetic flood dataset",
        data_updated_on: "2026-02-28",
      };
      for (const [key, value] of Object.entries(referenceMetadata))
        assert.equal(reference[key], value);
      await owner.request(
        datasetsPath,
        400,
        upload("invalid.csv", "longitude,latitude\n0,91\n"),
      );
      assert.equal((await owner.request(datasetsPath, 200)).length, 2);
      await other.request(datasetsPath, 404);
      await other.request(
        `/enterprises/${outsideEnterprise.id}/datasets/${source.id}/features`,
        404,
      );

      baseFeatures = await owner.request(
        `${datasetsPath}/${source.id}/features`,
        200,
      );
      const analysisPath = `/enterprises/${enterprise.id}/analysis`;
      const input = {
        sourceDatasetId: source.id,
        targetDatasetId: reference.id,
        operation: "intersection",
      };
      const result = await owner.request(analysisPath, 200, json(input));
      assert.deepEqual(result.matchedFeatureIds, [baseFeatures.features[0].id]);
      assert.equal(result.matches[0].referenceFeatureIds.length, 1);
      assert.deepEqual(
        await owner.request(`${analysisPath}/sessions`, 200),
        [],
      );
      const saved = await owner.request(
        `${analysisPath}/sessions`,
        201,
        json({ ...input, name: "Boundary check" }),
      );
      assert.deepEqual(
        (await owner.request(`${analysisPath}/sessions/${saved.id}`, 200))
          .result,
        result,
      );
      await other.request(`${analysisPath}/sessions/${saved.id}`, 404);
      const near = await owner.request(
        analysisPath,
        200,
        json({ ...input, operation: "proximity", distanceMeters: 3000 }),
      );
      assert.equal(near.matchedFeatureIds.length, 2);
    },
  );

  await t.test(
    "scenario changes and exports preserve the original and every unmodified feature",
    async () => {
      const path = `/enterprises/${enterprise.id}/scenarios`;
      const scenario = await owner.request(
        path,
        201,
        json({ datasetId: source.id, name: "Relocation" }),
      );
      scenarioPath = `${path}/${scenario.id}`;
      const moved = baseFeatures.features[0];
      await owner.request(`${scenarioPath}/features/${moved.id}`, 204, {
        ...json({ longitude: 0.05, latitude: 0 }),
        method: "PATCH",
      });
      const result = await owner.request(
        `${scenarioPath}/compare`,
        200,
        json({ targetDatasetId: reference.id, operation: "intersection" }),
      );
      assert.deepEqual(result.before.matchedFeatureIds, [moved.id]);
      assert.deepEqual(result.after.matchedFeatureIds, []);
      const exported = await owner.request(
        `${scenarioPath}/export/geojson`,
        200,
      );
      assert.deepEqual(exported.features[0].geometry.coordinates, [0.05, 0]);
      assert.deepEqual(exported.features[1], baseFeatures.features[1]);
      const csv = await owner.request(`${scenarioPath}/export/csv`, 200);
      assert.match(csv, /0\.05,0,"North, Site"/);
      assert.match(csv, /0\.03,0,"South Site"/);
      assert.deepEqual(
        await owner.request(`${datasetsPath}/${source.id}/features`, 200),
        baseFeatures,
      );
      await other.request(`${scenarioPath}/export/geojson`, 404);
    },
  );

  await t.test(
    "saved sites are scoped, versioned and reportable through a snapshot",
    async () => {
      const path = `/enterprises/${enterprise.id}`;
      const site = {
        id: randomUUID(),
        name: "Survey route",
        industry: "Energy",
        description: "Access lane",
        shape: "line",
        vertices: [
          [0.005, 0.001],
          [0.006, 0.002],
        ],
      };
      const saved = await owner.request(
        `${path}/coordinate-sites`,
        201,
        json(site),
      );
      await other.request(`${path}/coordinate-sites`, 404);
      const selection = json({ siteIds: [saved.id] });
      const { id } = await owner.request(
        `${path}/coordinate-sites/analysis-dataset`,
        201,
        selection,
      );
      assert.deepEqual(
        await owner.request(
          `${path}/coordinate-sites/analysis-dataset`,
          201,
          json({ siteIds: Array(5000).fill(saved.id) }),
        ),
        { id },
      );
      const updated = await owner.request(
        `${path}/coordinate-sites`,
        201,
        json({ ...saved, name: "Renamed route" }),
      );
      assert.equal(updated.revision, 2);
      await owner.request(
        `${path}/coordinate-sites`,
        409,
        json({ ...saved, name: "Stale edit" }),
      );
      const report = await owner.request(
        `${path}/analysis/report`,
        200,
        json({
          sourceDatasetId: id,
          targetDatasetId: reference.id,
          operation: "proximity",
          distanceMeters: 250,
        }),
      );
      assert.match(saved.site_code, /^SITE-\d{4,}$/);
      assert.equal(updated.site_code, saved.site_code);
      assert(report.includes(`"Survey route","${saved.site_code}"`));
      assert.match(report, /"Test boundary","[^"]+","proximity",250,111\.32/);
    },
  );

  await t.test(
    "an existing dataset can be marked as a reference without changing its features",
    async () => {
      const path = `${datasetsPath}/${source.id}/reference`;
      const details = {
        category: "airport",
        dataSource: "Synthetic survey",
        dataUpdatedOn: "2026-10-15",
      };
      const update = (fields) => ({ ...json(fields), method: "PATCH" });
      await other.request(path, 404, update(details));
      await owner.request(
        path,
        400,
        update({ ...details, dataUpdatedOn: "2026-02-30" }),
      );
      const marked = await owner.request(path, 200, update(details));
      assert.equal(marked.id, source.id);
      assert.equal(marked.reference_category, "airport");
      assert.equal(marked.data_source, details.dataSource);
      assert.equal(marked.data_updated_on, details.dataUpdatedOn);
      assert.deepEqual(
        await owner.request(`${datasetsPath}/${source.id}/features`, 200),
        baseFeatures,
      );
      const revised = await owner.request(
        path,
        200,
        update({ ...details, dataSource: "Updated source" }),
      );
      assert.deepEqual(
        (await owner.request(datasetsPath, 200)).filter(
          ({ id }) => id === source.id,
        ),
        [revised],
      );
    },
  );

  await t.test(
    "analysis jobs match the direct result and recover from a missing queue entry",
    async () => {
      const path = `/enterprises/${enterprise.id}/analysis`;
      const input = {
        sourceDatasetId: source.id,
        targetDatasetId: reference.id,
        operation: "intersection",
      };
      const direct = await owner.request(path, 200, json(input));
      if (!redisUrl) {
        const response = await owner.request(`${path}/jobs`, 202, json(input));
        assert.deepEqual(response, { status: "completed", result: direct });
        return;
      }
      async function completed(id) {
        const deadline = Date.now() + 23000;
        while (Date.now() < deadline) {
          const job = await owner.request(`${path}/jobs/${id}`, 200);
          if (job.status === "completed") return job.result;
          assert.notEqual(job.status, "failed", job.error);
          await delay(150);
        }
        assert.fail("Queued analysis did not complete");
      }

      const db = new Client({ connectionString: databaseUrl });
      await db.connect();
      let id;
      try {
        // A previous worker lost its Redis job before writing a result.
        const {
          rows: [job],
        } = await db.query(
          `INSERT INTO analysis_jobs (
             enterprise_id, account_id, source_dataset_id, target_dataset_id,
             spatial_check, status, attempt_count, updated_at
           ) VALUES ($1, $2, $3, $4, $5, 'running', 1, now() - interval '1 minute')
           RETURNING id`,
          [
            enterprise.id,
            ids.accounts[0],
            source.id,
            reference.id,
            { operation: "intersection" },
          ],
        );
        id = job.id;
      } finally {
        await db.end();
      }
      const accepted = await owner.request(`${path}/jobs`, 202, json(input));
      assert.equal(accepted.status, "queued");
      await other.request(`${path}/jobs/${accepted.id}`, 404);
      assert.deepEqual(await completed(accepted.id), direct);
      assert.deepEqual(await completed(id), direct);
    },
  );

  await t.test(
    "soft deletion hides work while preserving the enterprise and its data",
    async () => {
      const path = `/enterprises/${enterprise.id}`;
      await owner.request(path, 204, { method: "DELETE" });
      assert.deepEqual(await owner.request("/enterprises", 200), []);
      await owner.request(datasetsPath, 404);
      await owner.request(`${scenarioPath}/export/geojson`, 404);
      const db = new Client({ connectionString: databaseUrl });
      await db.connect();
      try {
        const {
          rows: [record],
        } = await db.query(
          `SELECT deleted_at IS NOT NULL AS deleted,
        (SELECT count(*)::int FROM features WHERE dataset_id = $2) AS features
        FROM enterprises WHERE id = $1`,
          [enterprise.id, source.id],
        );
        assert.deepEqual(record, { deleted: true, features: 2 });
      } finally {
        await db.end();
      }
    },
  );
});
