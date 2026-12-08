# Product requirements

Status: PROPOSED • Phase 0 • 2026-12-07. Source: the user's GeoIntel master implementation brief. No product functionality exists.

## Outcome and users
Help organizations reason about assets, geographic constraints and hypothetical changes without becoming a general GIS desktop suite. Owners administer organizations; admins manage data and members; analysts upload, analyse and propose changes; viewers read authorized resources. The complete workflow is Upload → Process → Visualize → Analyse → Identify Risks → Propose Changes → Reanalyse → Compare → Export.

## Functional requirements and delivery mapping

| ID | Module | Required outcome | Phase |
| --- | --- | --- | --- |
| FR01 | Identity | Registration, login/logout, secure sessions, profile, activation and protected routes | 2 |
| FR02 | Organizations | Onboarding, memberships, switching, OWNER/ADMIN/ANALYST/VIEWER, tenant isolation | 2 |
| FR03 | Workspaces/layers | CRUD; versioned map JSON; center/zoom/bearing/pitch/basemap; order, style, opacity and filters | 5 |
| FR04 | Datasets | CSV/GeoJSON upload, category, retained originals, versions, preview/properties/bounds, status/errors/archive/delete | 3–4 |
| FR05 | Ingestion | Explicit CRS policy, valid 2D geometry, normalization, batch staging, progress, retry and atomic publication | 4 |
| FR06 | Maps | Pan/zoom, visibility, styles, bounds, filtering, selection/inspector, drawing, saved state and bounded viewport retrieval | 5 |
| FR07 | Spatial engine | Proximity, intersection, containment, buffer and aggregation; matched/unmatched, statistics and persisted results | 6 |
| FR08 | Scenarios | Single immutable base version, point relocation/addition/exclusion, properties, undo/redo, reset/save, revisions, comparison and exports | 7 |
| FR09 | Intelligence | Flood exposure, coverage, environmental restrictions, regional counts and transparent inspection prioritization | 8 |
| FR10 | Reports | Counts, distribution, results, before/after modeled exposure and relocated feature count | 9 |
| FR11 | Export | Original/filtered/result/scenario CSV and GeoJSON; streaming, tenant checks and safe spreadsheet cells | 7/9 |
| FR12 | Operations | Durable jobs, progress/failure/retry/history, structured logs, audit, health, backups and restore | 1 onward; final 12 |

FR08 is central: imported versions remain unchanged. Actual data, a corrected import (new version), and a hypothetical scenario have distinct provenance. Polygon/line edits, multi-dataset scenarios and automated recommendations are future scope. KML/Shapefile follow CSV/GeoJSON after the initial release, with archive protections designed before acceptance.

## Nonfunctional acceptance targets
- Support at least 100,000 vector features in a documented benchmark; map initial load target <3 seconds and representative indexed spatial queries <2 seconds. These are unmeasured targets, not guarantees.
- Provisional upload cap 50 MiB (52,428,800 bytes), configurable together with row/vertex/property/depth limits. Set one byte limit consistently across browser, proxy and API.
- Tenant checks apply at API, job, SQL and file-download boundaries. Never rely only on frontend roles.
- The browser receives a bounded viewport page, not an unlimited dataset. Test core correctness without any external map provider.
- One local host, existing PostgreSQL/PostGIS, dedicated database/credentials, local files, Redis, Compose and private Tailscale HTTPS. No public data services or paid infrastructure dependency.
- Explain architecture, Python/GIS concepts, failures and trade-offs alongside implementation; maintain the mandatory module documents.

## Synthetic demonstration acceptance
Create seeded small fixtures for solar points, maintenance points, flood polygons, administrative polygons, protected polygons and roads. Mark every dataset and report SYNTHETIC / NOT AUTHORITATIVE. Provide a generator for larger measured benchmarks. Demonstrate organization creation, upload/processing, map/layers, intersection/proximity, scenario point relocation, reanalysis, before/after comparison and updated CSV/GeoJSON. No fictional flood data may be presented as actual environmental evidence.

## Proposed defaults requiring review, not hidden assumptions

| Topic | Proposed default | Decision deadline / risk |
| --- | --- | --- |
| Authentication | Opaque server sessions, no JWT refresh-token flow | Phase 2; mobile/external clients may change this |
| Registration | Operator-configurable registration; bootstrap first owner; disabled by default after setup | Phase 2; no email provider assumed |
| Activation/recovery | Operator-assisted activation/recovery initially; no claims of verified email | Phase 2; automated email would need separate scope |
| Membership | Add an existing registered user by exact email; no email invitations initially | Phase 2 |
| Viewer exports | Viewers can export data they can read; deletion/admin require stronger roles | Phase 2; confirm if organization policy requires restricting downloads |
| Geometry | 2D Point/MultiPoint/LineString/MultiLineString/Polygon/MultiPolygon; point-only scenario geometry edits | Phase 4/7 |
| Invalid input | Reject entire version with structured diagnostics; no implicit repairs | Phase 4 |
| CRS | CSV requires explicit CRS and coordinate mapping; RFC 7946 GeoJSON means WGS84 lon/lat | Phase 4 |
| Global edge cases | Reject unsplit antimeridian-spanning geometry and polar/domain-unsupported analysis with an explicit error initially | Phase 4/6; avoid misleading planar topology |
| Basemap | Provider-independent blank/offline style works by default; optional provider must be configured/licensed | Phase 5; no paid token assumed |
| Retention | Archive first; no automatic deletion of source versions or audit history | Phase 3/12; capacity and legal policy require operator input |
| Coverage/priority | Missing risk inputs mean UNKNOWN; flags/counts first, no unexplained composite score | Phase 8 |

Hosting OS/architecture, Docker mode, PostgreSQL/PostGIS versions and approved connectivity, hardware/storage budget, backup destination/RPO/RTO, tailnet setup and internet availability are unknown. They are not inferred from this development machine. Obtain only the nonsecret details needed before the dependent phase; credentials go in local protected configuration, never chat or tracked files.

## Exclusions
No AI/RAG/chatbots/embeddings, billing/subscriptions, cloud/Kubernetes/Terraform/Kafka, real-time collaborative editing, raster/GeoTIFF/satellite analytics, native mobile app, automatic suitability engine or full QGIS/ArcGIS replacement. No unrelated refactors or host changes.

## Traceability
[Implementation plan](IMPLEMENTATION_PLAN.md) maps these requirements to phase gates. [Testing strategy](TESTING_STRATEGY.md) maps critical failure cases to executable tests to be added. [Progress](PROGRESS.md) records actual status. Product requirements are broader than Phase 0: documentation does not satisfy a feature's implementation acceptance.
