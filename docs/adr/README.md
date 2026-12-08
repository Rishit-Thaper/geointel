# Architecture decision records

Accepted constraints come from the user brief. Proposed choices await review; no ADR implies implementation or runtime verification.

- [0001 — Use a modular monolith with separate worker](0001-use-modular-monolith.md): Accepted constraint; details proposed.
- [0002 — Use existing host PostgreSQL and PostGIS](0002-use-postgresql-postgis.md): Accepted user constraint.
- [0003 — Use Python for geographic ingestion](0003-use-python-for-geographic-ingestion.md): Accepted constraint; integration proposed.
- [0004 — Use persistent local filesystem storage](0004-use-local-filesystem-storage.md): Accepted user constraint.
- [0005 — Keep READY dataset versions immutable](0005-use-dataset-versioning.md): Accepted user constraint.
- [0006 — Use JSONB for flexible feature properties](0006-use-jsonb-for-feature-properties.md): Accepted baseline; validation proposed.
- [0007 — Use append-only scenario revisions and deltas](0007-use-delta-based-scenarios.md): Proposed; awaiting user review.
- [0008 — Use MapLibre with bounded GeoJSON loading](0008-use-maplibre.md): Accepted baseline; provider unresolved.
- [0009 — Use BullMQ with a PostgreSQL outbox and fencing](0009-use-bullmq-for-background-jobs.md): Accepted queue constraint; reliability design proposed.
- [0010 — Use Tailscale Serve for private HTTPS](0010-use-tailscale-for-private-deployment.md): Accepted user constraint.
- [0011 — Use opaque database-backed browser sessions](0011-use-server-side-sessions.md): Proposed; awaiting review before Phase 2.
- [0012 — Enforce tenant and version consistency in application and database](0012-enforce-tenant-and-version-consistency.md): Proposed; awaiting user review.
- [0013 — Pin analysis and export inputs to immutable provenance](0013-pin-analysis-and-export-inputs.md): Proposed; awaiting user review.
