# Testing strategy

Status: PLANNED. Phase 0 runs documentation checks only; there is no runtime suite. No application test, PostGIS query, lint/typecheck or build has run.

## Test boundaries
Jest covers backend validation, authorization and domain rules; Vitest covers web state/interaction helpers; Pytest covers processor parsing/geometry/CRS; real PostgreSQL/PostGIS covers SQL/constraints/transactions; Playwright covers the complete workflow. Mocking a PostGIS function cannot prove spatial correctness. Use a disposable isolated PostGIS container for CI, never the host production database. Database test startup must reject non-test names/hosts unless an explicit isolated test harness supplies them. CI can use fake map styles with deterministic fixtures, not external tiles.

## Deterministic synthetic fixtures
Keep a fixed generator seed and explicit expected geometry. Basic topological fixture: square polygon ((0 0,1 0,1 1,0 1,0 0)); points A=(0.5,0.5), B=(1,0.5) on edge, C=(2,0.5) outside. INTERSECTS and COVERS match A/B; point containment matches A only. A second overlapping region demonstrates double regional counts. These are mathematical test fixtures, never authoritative geography.

Metric fixture uses a known local maintenance point and points constructed at known geodesic distances with PyProj; verify ST_DWithin inclusion/exclusion with explicit tolerance and exact-limit cases separately. Cross-check CRS transforms with known reference coordinate pairs; do not only roundtrip the same buggy implementation. Use a local projected CRS suitable for fixture extent when comparing area/distance. Include all six supported types, invalid bowtie polygon, empty geometry, invalid latitude, NaN/Infinity, swapped coordinate cases and missing CRS.

Scenario fixture: viewport [0,0,1,1], base A inside and C outside. At revision 1 move A to (2,2), C to (0.2,0.2), add D inside and exclude B. Expect C/D only in viewport; A must not survive at its original location. Revision 0 remains unchanged. At revision 2 move C outside; latest selection must not resurrect revision 1. Full export includes unchanged base features and effective deltas exactly once, excludes deleted features and uses effective coordinates.

## Required cases and evidence

| Area | Test and expected behavior | Level / phase |
| --- | --- | --- |
| Identity | Password hash verification; wrong password generic error; session expiry/revocation; login rotation; inactive user rejected | Jest + DB + E2E / 2 |
| Browser auth | CSRF absent/wrong token and Origin rejected; cookie flags; logout invalidates session | API integration + Playwright / 2 |
| Membership | Org creation+owner atomic; concurrent last-owner demotion/removal cannot leave zero owners; admin escalation denied | DB transactions / 2 |
| Tenant isolation | Tenant A attempts every read/write/delete/download with tenant B UUID and nested foreign refs; scoped background context | Real DB + API matrix / every module |
| Constraints | Composite FK rejects layer→foreign version; scenario→foreign base feature; analysis→wrong scenario revision/base/workspace | Actual migrations/PostGIS / 3–7 |
| Upload | Size limit, unsafe paths/symlinks, malformed content, mixed encoding, checksum mismatch, storage exhaustion | Unit + filesystem integration / 3 |
| Retry/idempotency | Same request key/body returns same resource, altered body 409; repeated delivery produces one published version | DB + Redis + processor / 3–4 |
| Failure windows | Crash before rename, after rename before DB, after DB before queue, after queue before published marker | Fault-injection integration / 3–4 |
| Fencing | Expired attempt resumes after new attempt starts; stale staging cannot publish; READY features remain immutable | DB + worker integration / 4 |
| Ingestion | Missing/unknown CRS, invalid coordinates/types/topology, empty dataset reject wholly; diagnostic row/feature present | Pytest + PostGIS / 4 |
| Batch/memory | 100k seeded features, bounded staging and processor RSS; public reads see none before READY | Integration/benchmark / 4/10 |
| Maps | Saved map style/order/filter restored; canceled viewport responses cannot overwrite newer view; limit/truncation visible | Vitest + Playwright / 5 |
| Spatial | Boundary covers vs contains, metre distances, zero matches, duplicate target matches, overlaps and zero-count regions | Actual PostGIS / 6 |
| Analysis | Input IDs/parameters/engine metadata fixed; partial results hidden; retries do not duplicate output | DB + worker / 6 |
| Scenario changes | Created key/provenance/nullability checks; base immutable; local undo/redo; saved reset is new revision | Unit + DB + E2E / 7 |
| Scenario viewport | Move in/out, repeated moves, deleted and created features at each revision, base remains identical | PostGIS regression / 7 |
| Concurrency | Two saves against revision r: one wins, other 409; idempotency retry returns original revision | DB barrier/concurrent requests / 7 |
| Reproducibility | Run at r unchanged after r+1, export queued at r unaffected; comparisons require same target and rule versions | DB + worker / 7–9 |
| Exports | All effective features once; point coords updated, nonpoint WKT, JSON properties preserved; formula cells neutralized | Unit + stream integration / 7/9 |
| Large export | Slow consumer/cancellation, disk-full, atomic file publication, expiry and reauthorized download | Integration / 9–10 |
| Intelligence | Rule flag/count explanations; missing evidence UNKNOWN; no unsupported safety labels | Unit + E2E / 8 |
| Operations | Queue loss reconstruction, service restart, backup+files restored, tailnet-only entry | Operational drills / 12 |

## E2E acceptance workflow
Register/activate under chosen policy → create org → create workspace → upload synthetic assets, floods and maintenance datasets → wait for actual READY → add/configure layers → intersection and proximity → create scenario at base revision 0 → relocate point after drag-end validation → save revision 1 → reanalyse pinned revision → compare → export complete CSV/GeoJSON and verify coordinates/counts against PostGIS. Include second-tenant access attempts and an invalid upload. No successful step may be replaced by fake data in final acceptance.

## Performance methodology
Record CPU/RAM/OS/storage, database/PostGIS/PROJ/container versions, feature count/type/vertices/property distribution, seed, bbox/selectivity, concurrency and network. Measure cold/warm separately; repeat enough trials and report median/p95, peak memory and query plans. Include data generation/load times separately from analysis. Targets: 100k features, <3s initial useful map, <2s representative indexed spatial queries. Define start/end events (navigation to first useful feature render; query submission to complete rows) before comparing. A missed target is a reported finding, not permission to weaken correctness. Use isolated data for EXPLAIN ANALYZE because it executes the query.

## Execution and reporting
Phase 1 provides real commands/CI; until then no pnpm/pytest script exists here. Future reports must list exact command, environment, exit/result, test counts and blockers, and distinguish Passed / Failed / Not executed / Blocked. Coverage percentage alone is not correctness. Required meaningful tests travel with each phase; broaden only when unresolved risk justifies it.

Phase 0 verification checks required files, local Markdown links, balanced code fences, all 19 schema entities in both diagrams, required flows and ADR structure. It is not a Mermaid/Eraser renderer or a PostGIS validator. Inspect diagrams in a renderer before marking rendering verified.
