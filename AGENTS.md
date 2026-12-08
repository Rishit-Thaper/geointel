# GeoIntel engineering instructions

## Scope and starting point
GeoIntel is a self-hosted, industry-independent geospatial intelligence and scenario planning platform. Renewable energy is the synthetic demonstration, not the data model. Read this file, README.md, docs/PROGRESS.md, relevant architecture, module documents and ADRs before changes. Current scope is Phase 0 documentation only. Stop for user approval before Phase 1 or any later major phase.

## Architecture and stack
Use a pnpm/Turborepo monorepo: apps/web (Next.js/React), apps/api (NestJS modular monolith), apps/worker (NestJS/BullMQ), services/geo-processor (Python/FastAPI). Shared TypeScript packages live under packages/. Use TypeORM and parameterized PostGIS SQL, Redis, persistent local files and existing host PostgreSQL with a dedicated geointel database. Exact dependency versions require compatibility verification before pinning. No managed clouds, Kubernetes, Kafka, production database container, MinIO or additional services without a concrete approved need. Same-origin HTTPS via Tailscale Serve; application authorization remains mandatory.

## Coding and contracts
Strict TypeScript; explicit Python type hints; small functions; thin controllers; domain services own rules. Validate every external boundary. Shared contracts/OpenAPI are the API source of truth; generate the client. Python has explicit versioned internal contracts. Do not force complex spatial queries through ORM abstractions. Never represent placeholder responses as working functionality. Explain new dependencies and significant trade-offs first.

## Security and database
All tenant-owned reads, writes, jobs, downloads and joins require organization scoping. Derive identity from the session; check current membership and role server-side. Composite foreign keys enforce tenant and version consistency. Use transactions for related changes, explicit migrations and synchronize:false. Keep runtime roles separate from the migrator; never use a superuser. READY dataset features and committed scenario revisions are immutable. No production data, unrelated database, PostgreSQL configuration or destructive host changes without explicit approval. Never log or commit passwords, tokens, credentials, private datasets or Tailscale keys. Do not commit or push unless asked.

## Geographic correctness
Use longitude then latitude in GeoJSON; normalized storage is 2D EPSG:4326. Require explicit CRS for CSV; apply documented RFC 7946 policy for GeoJSON. Never guess an unknown CRS or silently repair/drop data. Validate supported geometry, finite coordinates, ranges and topology. Distances/areas use geography or a suitable projected CRS, never raw degree measurements. Distinguish ST_Covers from ST_Contains. Scenario deltas never overwrite imports; merge at a specified revision BEFORE viewport filtering. Analysis and export bind immutable input versions and exact scenario revisions. Say “outside known flood-risk zones,” never “guaranteed safe.”

## Verification and documentation
Use Jest for backend business rules, Vitest for frontend, Pytest for Python, Playwright for workflows, and actual disposable PostgreSQL/PostGIS for integration tests. Test tenant isolation, retries, spatial boundaries, moved features, exclusions, concurrency and stale results. Synthetic deterministic fixtures only. Run relevant checks; report passed, failed, not executed and environment-blocked separately. Do not claim unexecuted tests passed or performance without measurements.

Maintain docs/PROGRESS.md on every task. Synchronize architecture, schema, API, module, data-flow and ADR documents with implementation. Module status is PLANNED, IN_PROGRESS, IMPLEMENTED or VERIFIED. Follow the 15-section template in docs/modules/README.md, including knowledge transfer and manual verification. Documentation describes actual behavior and explicitly labels proposals.

## Working process and done criteria
Before substantial implementation, state objective, scope/files, database/API changes, dependencies, risks, testing, documentation and acceptance criteria. Obtain approval before major architecture changes, destructive operations or beginning a new phase. Implement only approved scope, verify it, update documentation and explain execution/data flow, database tables, important files, concepts and limitations. A feature is done only when functionality, authorization, validation, error handling, tests, documentation, manual verification and known limitations are addressed. Generated code alone is insufficient.

<!-- CODEGRAPH_START -->
## CodeGraph
In repositories indexed by CodeGraph (a `.codegraph/` directory exists at the repo root), reach for it BEFORE grep/find or reading files when you need to understand or locate code:

- MCP tool: `codegraph_explore` provides symbols, source and call paths. Name a file or symbol for current line-numbered source; discover the deferred tool if necessary.
- Shell fallback: `codegraph explore "<symbol names or question>"`.

If `.codegraph/` does not exist, skip CodeGraph entirely. Indexing is the user's decision.
<!-- CODEGRAPH_END -->
