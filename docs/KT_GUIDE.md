# GeoIntel knowledge transfer guide

Status: Phase 0 orientation. Only planning documents exist. This guide explains the proposed system and where implementation should begin; it does not describe running services.

## Product and reading roadmap
GeoIntel helps an organization bring geographic evidence together, test spatial relationships and compare proposed asset changes without destroying original data. Renewable energy is a synthetic demonstration. The core workflow is upload → ingest → map → analyse → edit scenario → reanalyse → compare → export.

1. Read [product requirements](PRODUCT_REQUIREMENTS.md) for scope, defaults and unresolved choices.
2. Read [architecture](ARCHITECTURE.md) for boundaries and destination repository tree.
3. Read [GIS concepts](GEOSPATIAL_CONCEPTS.md), especially coordinate order, CRS, geometry/geography and boundary predicates.
4. Read [database design](DATABASE_SCHEMA.md), first immutable versions, then composite tenant keys, then scenario revisions/deltas.
5. Read [security](SECURITY.md) and [API](API_SPECIFICATION.md) before identity/tenant implementation.
6. Follow [upload](data-flows/DATASET_UPLOAD_FLOW.md) → [processing](data-flows/GEOGRAPHIC_PROCESSING_FLOW.md) → [recovery](data-flows/ERROR_RECOVERY_FLOW.md).
7. Follow [workspace](data-flows/WORKSPACE_LOADING_FLOW.md) → [map](data-flows/MAP_RENDERING_FLOW.md) → [analysis](data-flows/SPATIAL_ANALYSIS_FLOW.md).
8. Study [scenario editing](data-flows/SCENARIO_EDITING_FLOW.md), [scenario analysis](data-flows/SCENARIO_ANALYSIS_FLOW.md) and [export](data-flows/DATA_EXPORT_FLOW.md) together: all must use the same effective-feature relation.
9. Read [ADRs](adr/README.md), [testing](TESTING_STRATEGY.md), [development](DEVELOPMENT_GUIDE.md) and [deployment](DEPLOYMENT.md).
10. Check [progress](PROGRESS.md) and [phase gates](IMPLEMENTATION_PLAN.md) before changing anything.

## Repository walkthrough
Today AGENTS.md holds durable instructions, README.md gives status, and docs/ contains the design. docs/adr explains decisions, docs/data-flows connects boundaries, docs/modules explains high-risk modules and docs/diagrams provides machine-readable ERD sources. apps/, services/, packages/, infrastructure/, sample-data/ and CI do not yet exist. Their intended ownership is in ARCHITECTURE.md. Do not hunt for functions or run npm commands in a planning-only repository.

## Architecture in plain language
The browser handles presentation and temporary edits. NestJS API authenticates, authorizes and records durable intent. NestJS worker handles retries and long operations. Python translates source files into validated geographic rows. PostGIS stores/query relationships and is authoritative for spatial analysis. Redis delivers jobs; it is not the only record that a job should exist. Local storage retains original files and generated exports. A single HTTPS tailnet address routes pages and API requests.

## Database walkthrough
The original 14 tables remain recognizable: users, organizations, organization_members, workspaces, workspace_layers, datasets, dataset_versions, dataset_features, analysis_runs, analysis_results, scenarios, scenario_feature_changes, processing_jobs and audit_logs. Add auth_sessions, scenario_revisions, outbox_events and export_jobs; ingestion_staging_features is transient operational storage. Session identity is global; most business rows are organization-scoped.

A dataset is a catalog identity; a version is an immutable imported snapshot; a feature is geometry+properties within that version. A workspace layer references a version and adds display choices. A scenario references one version and records only differences. Each save has a revision. A run/export pins a revision, never an unspecified changing head. A composite foreign key proves that a child references a parent in the same organization/version; a guarded query still needs to prove the requester may read it.

## Service and geographic data flow
A CSV longitude/latitude pair with explicit CRS becomes a typed geometry after validation/transformation. Python writes fenced staging batches. Worker publishes all features in one transaction and marks READY. A map request fetches a bounded GeoJSON page, renders it through MapLibre and exposes escaped properties. Dragging a point changes local state; drag-end validation asks PostGIS for modeled relationships. Saving appends deltas; reanalysis reads that immutable revision. Export streams the same effective dataset including unchanged features, rather than only visible map markers.

## Priority module guides
- [Authentication](modules/AUTHENTICATION.md) and [organizations](modules/ORGANIZATIONS.md).
- [Geographic ingestion](modules/GEOGRAPHIC_INGESTION.md) and [Python learning guide](modules/PYTHON_PROCESSOR.md).
- [Spatial analysis](modules/SPATIAL_ANALYSIS.md).
- [Scenario planning](modules/SCENARIO_PLANNING.md) and [data export](modules/DATA_EXPORT.md).
- [Complete module documentation inventory/template](modules/README.md).

## Debugging roadmap
Start from an observable resource state and correlate requestId/jobId/attemptToken. UPLOADED with no work: inspect outbox/relay. PROCESSING stalled: lease, worker heartbeat, Python validation and disk. Failed version: structured diagnostic and original source hash, not hidden repairs. Missing map feature: org/version/revision/filter/bbox and selected layer; a scenario move uses proposed coordinates. Different report: compare target versions, rule parameters and scenario revision before assuming nondeterministic PostGIS. Unauthorized request: session, active status, membership, role, CSRF and scoped lookup; never “fix” it by disabling tenant guards.

There are no logs, databases or commands to inspect yet. Development setup and production connectivity become executable in Phase 1; deployment backups/restore are verified on the chosen host in Phase 12. Unknown host OS/credentials/configuration remain unknown.

## Technical interview anchors
- Why a modular monolith plus worker? Business rules stay cohesive while long operations run independently.
- Why Python? Mature GIS libraries and explicit parsing/CRS boundary, with contract/packaging costs.
- Why outbox and fencing? Reliable intent across DB/Redis plus protection from late duplicate workers.
- Why PostGIS? Spatial indexes and correct topology/metre-based predicates beside transactional data.
- Why immutable versions and revisions? Historical analyses need stable evidence and proposed changes must not overwrite reality.
- Why no duplicated original geometry in deltas? The immutable base already provides it; retain that base to keep the comparison valid.
- Why not claim safe after no flood intersection? Only the available modeled evidence was tested; absence of a known intersection is not a guarantee.

Before moving to Phase 1, understand the boundaries, proposed auth strategy, tenant consistency rules and scenario resolution semantics. Approval starts foundation work only, not all business modules.
