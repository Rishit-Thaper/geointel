# System architecture

Status: PROPOSED, not implemented. Phase 0, 2026-12-07. The user's topology is retained; implementation choices below await review.

## System and trust boundaries

```mermaid
flowchart TD
    Browser[Browser on authorized tailnet] --> TS[Tailscale Serve HTTPS on host]
    TS --> Entry[Loopback application entry point]
    Entry -->|pages and assets| Web[Next.js web]
    Entry -->|api/v1| API[NestJS API modular monolith]
    API --> DB[(Existing host PostgreSQL and PostGIS)]
    API --> Files[(Persistent local files)]
    API -->|transactional outbox| DB
    Worker[NestJS worker and outbox relay] --> DB
    Worker -->|publish and consume| Redis[(Redis and BullMQ)]
    Worker -->|authenticated internal HTTP| Python[FastAPI geo processor]
    Python -->|bounded staging writes| DB
    Python -->|read retained sources| Files
    Worker -->|stream exports| Files
```

Compose has five application services: web, api, worker, geo-processor, redis. Propose Next.js server rewrites for `/api/v1/*` to the API, keeping one loopback-published web port and no extra proxy initially. Validate upload streaming, body limits, timeouts and error propagation in Phase 1/3. Add a small reverse proxy only if measured routing limitations require it, with an ADR update. Browser calls relative URLs; SSR may use the internal API origin with explicit cookie forwarding and no shared caching of private data. Tailscale terminates external TLS. Internal HTTP is confined to the host bridge; this is a documented single-host trust assumption, not end-to-end encryption.

## Ownership and module boundaries

| Boundary | Owns | Does not own |
| --- | --- | --- |
| Web | MapLibre view, Terra Draw interaction, forms, accessible panels, query cache and unsaved edit history | Authorization, authoritative risk evaluation, arbitrary SQL |
| API identity | Users, sessions, credentials and account status | Tenant selection from untrusted cookies |
| API organizations | Membership, roles and onboarding transaction | Geographic parsing |
| API workspaces | Saved map/layer JSON, filters, ordering and workspace lifecycle | Mutating dataset contents |
| API datasets/storage | Version lifecycle, uploads, storage keys, archive policy | Python geometry algorithms |
| API analysis | Validated operations, input snapshots, run orchestration and result access | Industry-specific prioritization policy |
| API scenarios | Revision transactions, delta consistency and effective-feature query | Overwriting imported features |
| API intelligence/reporting | Documented rule sets and comparisons of compatible runs | Invented scientific certainty |
| API exports/audit | Download authorization, export requests and transactional audit | Public filesystem URLs |
| Worker | Outbox relay, durable leases, retries, finalization, PostGIS analysis and streamed export | Public HTTP auth or custom CSV parsing |
| Python | Parse/validate/transform and write fenced staging batches | Membership, organization business rules, READY publication |
| PostGIS | Stored geometry, constraints, indexes, spatial predicates and transactions | Frontend state or a task queue |
| Redis/BullMQ | Delivery/coordination under at-least-once assumptions | Sole durable record of job intent |

API/worker share domain infrastructure from `packages/backend-core`; keep transport controllers in API and queue handlers in worker. Avoid importing the API bootstrap into worker. Python owns parsing once; NestJS validates upload envelope and job context, not duplicate GIS parsing. API defines the internal processing contract; contract fixtures and generated OpenAPI/client checks prevent cross-language drift.

## Proposed repository layout
Only root documentation and docs/ exist today. This is the approved-for-review destination, not a statement that these files exist.

```text
apps/web/                 Next.js app, feature components, frontend tests, README
apps/api/                 NestJS controllers/guards/modules and backend tests
apps/worker/              NestJS queue bootstrap, handlers and recovery loops
services/geo-processor/   app/, tests/, pyproject.toml, locked deps, README
packages/contracts/      versioned request/response schemas, OpenAPI artifacts
packages/api-client/     generated browser client
packages/backend-core/   shared domain services, entities, migrations and SQL
packages/ui/             shared UI primitives introduced when reused
packages/eslint-config/   shared lint rules
packages/typescript-config/ strict compilation configurations
infrastructure/docker/   service Dockerfiles
infrastructure/database/ operator-reviewed role/bootstrap SQL, not auto-run
infrastructure/deployment/ development/test/self-hosted Compose overlays
infrastructure/scripts/  setup, verification, backup/restore and updates
sample-data/             deterministic SYNTHETIC fixtures and generator
.github/workflows/       lint, types, tests, builds, isolated PostGIS CI
AGENTS.md, README.md, .env.example, .gitignore
pnpm-workspace.yaml, package.json, pnpm-lock.yaml, turbo.json
docker-compose.yml       no production database service
```

## Durable state and recovery
PostgreSQL records intent, job lifecycle, input snapshots, output publication and audit. Redis messages reference job IDs, not files or secrets supplied by clients. Local storage uses opaque keys on one configured filesystem; atomic rename finalizes upload bytes before the database references them. Database transactions cannot atomically commit filesystem writes or Redis publication. An outbox and reconciliation close these gaps; see [error recovery](data-flows/ERROR_RECOVERY_FLOW.md).

A job lease has a fencing token: each attempt receives a strictly increasing number. Python writes only into that attempt's staging rows. Finalization checks that it still owns the lease. A late earlier attempt cannot publish after retry. Successful dataset versions never return to PROCESSING. Failed/retried attempts remain observable without exposing partial features.

## State and reproducibility
TanStack Query owns server state; Zustand owns ephemeral map tools, selection and undo/redo. Saved workspace map state is validated JSONB with a schema version. A save creates a scenario revision transaction; every analysis/export pins base version, revision and parameters. Run metadata includes algorithm/rules version, application build, PostGIS/PROJ versions and input checksums. Reproduction means traceable inputs and stored outputs; bit-for-bit recomputation across library upgrades is not promised.

## Performance and limits
Use bounded GeoJSON viewport requests first. Merge scenario overrides before spatial filtering. Add geometry and geography GiST indexes matching queries; measure with EXPLAIN (ANALYZE, BUFFERS) on isolated representative fixtures. Clustering/simplification are visual-only. Consider tiles/deck.gl only after measurements establish a bottleneck. Parsing and exports use bounded batches/cursors; GeoPandas is not permission to load an entire large file into memory. Parsing limits also cover vertices, properties and nesting.

## Decision references
See [ADRs](adr/README.md), [database design](DATABASE_SCHEMA.md), [security](SECURITY.md), [deployment](DEPLOYMENT.md) and [API](API_SPECIFICATION.md). These designs are proposals; neither service connectivity nor throughput has been verified.

## Architecture risk register

| Risk | Impact | Required mitigation / evidence |
| --- | --- | --- |
| Missing tenant predicate | Cross-organization disclosure | Scoped repository interfaces, composite reference constraints, two-tenant tests for API/worker/export; evaluate tested RLS before broader exposure |
| Mutable scenario input | Historical conclusions silently change | Append-only revision FK on every run/export; stale-head and concurrent-save tests |
| Retry after partial effect | Duplicate features or misleading READY | Durable outbox, attempt fencing, isolated staging and atomic publication; fault-injection tests |
| Large/hostile input expansion | Host memory/disk exhaustion | Limits on bytes/features/vertices/properties, bounded parsing and batches, quotas and measurements |
| Native GIS binary mismatch | Deployment import/transform failures | Pin resolved wheels/container architecture; smoke tests and PostGIS/PROJ metadata |
| Incorrect CRS/units/boundaries | Wrong geographic conclusions | Explicit CRS policy, always_xy, geography/projected metres, boundary fixtures and unsupported-extent rejection |
| Single-host outage or inconsistent backups | Lost evidence or unrecoverable file references | Coordinated DB/file backups and isolated restore drill; agreed RPO/RTO |
| Proxy limits/basemap network | Broken upload or unusable map | Same-origin streaming test; offline blank style; licensed/configured optional providers |

No risk is marked resolved merely by writing a mitigation. Phase acceptance requires execution evidence.
