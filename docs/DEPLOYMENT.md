# Self-hosted deployment design

Status: PROPOSED. No Compose file, Dockerfile, deploy script or host change is included in Phase 0. Commands below are future operator-reviewed procedures, not instructions to execute on an unidentified production host.

## Topology and environment separation
Use the existing host PostgreSQL/PostGIS and a dedicated `geointel` database with dedicated roles. Compose runs web, API, worker, FastAPI processor and Redis. Publish only web to a configurable loopback port; proposed example 127.0.0.1:3000. Tailscale Serve on the host forwards private HTTPS to that entry. Web routes `/api/v1` internally to API; no separate browser API origin. Redis/API/processor ports are never host-published. Worker has no public listener. Use Tailscale Serve, not Funnel; [Serve is private to the tailnet](https://tailscale.com/docs/features/tailscale-serve).

| Environment | Database | Files/network | Purpose |
| --- | --- | --- | --- |
| Development | Explicit developer-approved dedicated database, never unrelated databases | Local source mounts; loopback entry; separate storage root | Iteration and debugging |
| Isolated tests/CI | Disposable PostGIS container/database with random test credentials | Temporary files, deterministic fixtures, no external tiles | Destructive migration/integration tests safely |
| Self-hosted | Existing host database named geointel | Persistent local volume/root, internal bridge, private HTTPS | Actual deployment |

Production Compose must not start PostgreSQL implicitly. Test Compose is a separate explicit invocation, with guardrails refusing a non-test database. Redis persistence is recommended, but jobs recover from PostgreSQL/outbox even after queue loss. Use restart policies, non-root containers, read-only source mounts for Python, writable scratch/staging only where needed, resource limits, graceful stop timeouts, health checks and versioned images. Health depends_on ordering is not failure recovery; applications still retry dependency connections.

## Unknown host information and safe connectivity
Before host integration obtain OS/architecture, Docker Desktop vs native/rootless engine, installed PostgreSQL/PostGIS versions, approved listener/auth method, available storage and memory, and tailnet HTTPS configuration. Do not infer these from the developer laptop. Never ask to paste credentials into chat.

Docker Desktop generally provides host.docker.internal; verify from the actual container. On native Linux, an explicit `extra_hosts: ["host.docker.internal:host-gateway"]` may be required where supported. A name mapping does not make a loopback-only PostgreSQL listener reachable. Rootless Docker and custom bridges may have different routes. Inspect resolution/route and connect using the dedicated test credentials first. If host listening, pg_hba or firewall changes are needed, prepare a minimal rule for the actual subnet/database/role for operator approval; do not use unrestricted 0.0.0.0/0 or alter unrelated databases. Published ports can expose a bridge service outside the host unless scoped; [Docker bridge networking documentation](https://docs.docker.com/engine/network/drivers/bridge/).

Operator-approved preflight should inspect only the intended instance: `SELECT version();`, extension availability, and after connecting to the intended database `SELECT PostGIS_Full_Version();`. Installing/enabling extensions and creating roles/databases requires explicit host approval and a reviewed script. Runtime services never create extensions at startup. No credentials, PostgreSQL version or listening configuration has been discovered in Phase 0.

## Configuration contract to implement in Phase 1

| Variable group | Validation |
| --- | --- |
| APP_ORIGIN, INTERNAL_API_URL | One explicit HTTPS production origin; private API service URL; reject wildcard origin |
| API_DATABASE_URL, WORKER_DATABASE_URL, GEO_DATABASE_URL, MIGRATION_DATABASE_URL | Dedicated least-privilege credentials; database geointel in self-hosted mode; never logged |
| REDIS_URL | Internal service and authentication configuration; no public published port |
| STORAGE_ROOT, SCRATCH_ROOT | Absolute approved paths, safe ownership, free-space checks and same-filesystem final rename |
| PROCESSOR_SERVICE_SECRET / capability signing secret / SESSION_CSRF_SECRET | Separate high-entropy secrets injected securely; no checked-in defaults; rotation/revocation procedures documented |
| SESSION_IDLE_SECONDS, SESSION_ABSOLUTE_SECONDS | Positive, idle no greater than absolute; production secure cookies |
| UPLOAD_MAX_BYTES, MAX_FEATURES, MAX_VERTICES, MAX_PROPERTY_BYTES | Positive bounded budgets; proxy/API/processor limits consistent |
| WORKER_CONCURRENCY, JOB_MAX_ATTEMPTS, JOB_LEASE_SECONDS | Bounded; lease refresh/timeout/fencing aligned |
| MAP_STYLE_ID / optional provider config | Allowlisted style, attribution and licence, optional network |
| REGISTRATION_ENABLED, NODE_ENV, LOG_LEVEL | Explicit enums/booleans; no accidental bootstrap/production debug mode |

Not every variable is needed by every service. Env validation must be service-specific; never send database URLs or internal secrets into NEXT_PUBLIC variables. Phase 1 .env.example will show names/placeholders only and document development exceptions to secure cookie behavior.

## Storage and backup contract
Source key shape `org/<orgUUID>/versions/<versionUUID>/source`; temporary uploads and export keys are generated, never user filenames. API owns source creation; Python reads originals; worker owns generated exports. Reject symlinks and traversal. Write temp files on the destination filesystem, flush/finalize with atomic rename, then create database reference. Failed database commits leave discoverable orphan files; do not delete them until reconciliation proves unreferenced beyond a grace period. Provision disk monitoring and reserve space for uploads + staging + results + backups.

Proposed initial backup procedure requires a maintenance window because a database snapshot alone does not snapshot local files:
1. Stop new mutations, pause publication/recovery, drain or fence in-flight jobs and stop deletion/cleanup. Confirm quiescence.
2. Take a custom-format pg_dump of **only** geointel with an appropriately versioned client. Secrets via protected credential file, never command-line text. Record app/migration/PostGIS versions.
3. Copy retained originals and export files plus manifest of storage keys/checksums while mutations remain paused. Store dump+manifest+files as one backup generation.
4. Verify dump listing and file hashes, encrypt/protect backup storage, then resume services. Keep a copy outside the hosting disk; destination and retention are operator decisions.
5. Periodically restore to an isolated database/storage root and verify sample geometry, tenant counts, source checksums and scenario/run references. RPO/RTO are undefined until measured and approved.

Example future command shape: `pg_dump --format=custom --dbname=geointel --file=<backup-generation>/geointel.dump` using preconfigured protected credentials. This is not a run command today. Do not copy a live PostgreSQL data directory as a substitute for a consistent backup.

## Restore and update procedure to implement
Restore into an isolated target first: provision approved compatible PostgreSQL/PostGIS, restore dump with reviewed roles/ownership, restore files to a new root and validate hashes, run migration compatibility checks, discard/rebuild Redis delivery state from durable job records, fence orphaned leases and verify reports/scenarios. Never let restored workers contact the live database or filesystem. Production cutover needs explicit approval and a maintenance window. A backup is not verified until a restore drill passes.

Updates: review changelog/migrations, back up database+files, build pinned images, run tests, drain workers, apply migrations once using migrator role, start services, verify readiness and smoke flow, then resume. Keep previous images. Rollback app images only if schema remains compatible; otherwise restore the coordinated backup with known data-loss window. Prefer expand/contract migrations and never auto-run destructive migrations on every service startup.

Tailscale setup later requires authenticated host enrollment, DNS/HTTPS readiness, approved tailnet access rules and Serve forwarding to the loopback entry. Inspect current CLI help before providing exact commands. No public Funnel, public database, Redis port or processor endpoint.

## Troubleshooting and acceptance
Connection refused: inspect actual host route/listener before changing config. Authentication denied: verify dedicated database/role and matched approved pg_hba rule. Stuck QUEUED: outbox, Redis connectivity and worker heartbeat. PROCESSING stalled: lease owner/heartbeat, Python errors and disk space. Partial data: inspect staging only; public version must remain not READY. Source missing: compare storage root/mount/key and backup manifest. HTTPS/cookie failures: exact APP_ORIGIN, trusted proxy headers and Secure cookie. Export failure: snapshot refs, permissions and disk quota.

Phase 1 verifies Compose configuration and internal health in an available approved environment; it may be blocked from host DB readiness pending infrastructure details. Phase 12 proves restart/recovery, private-only exposure, a complete demo, backup/restore drill and written operator procedures on the actual host.
