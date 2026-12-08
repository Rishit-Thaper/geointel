# Geographic Ingestion

Status: PLANNED. Phase 0 design only.

## 1. Module overview

Turn uploaded CSV/GeoJSON into validated indexed features without losing original bytes or exposing partial data.

## 2. Responsibilities

API owns upload envelope/version/job; worker owns durable attempt and publication; Python owns parsing/normalization/staging. No duplicated domain authorization in Python.

## 3. Architecture

Local files + DB outbox → BullMQ → NestJS worker → internal FastAPI → fenced staging → atomic finalization. See ARCHITECTURE.md.

## 4. File structure

Planned dataset/storage API modules, packages/backend-core/src/ingestion/, apps/worker/src/ingestion/ and services/geo-processor/app/; files uncreated.

## 5. Code execution flow

See [upload](../data-flows/DATASET_UPLOAD_FLOW.md), [processing](../data-flows/GEOGRAPHIC_PROCESSING_FLOW.md) and [recovery](../data-flows/ERROR_RECOVERY_FLOW.md) diagrams.

## 6. Data flow

Example CSV longitude=77.6,latitude=12.9 plus explicit EPSG:4326 becomes a Point with properties; source remains unchanged. Batch rows carry job/attempt token so stale attempts cannot become authoritative.

## 7. Database interactions

datasets, dataset_versions, processing_jobs, outbox_events, ingestion_staging_features, dataset_features, audit_logs. Stage incrementally; final publication transaction validates lease and copies complete output before READY.

## 8. API contracts

Upload returns 202 and IDs. Poll job returns phases/progress/errors. Internal Python v1 accepts committed job context and returns STAGED, not READY; see API_SPECIFICATION.md.

## 9. Frontend integration

Upload form asks coordinate columns/CRS for CSV, shows status/errors and disables map usage until READY. Never animate fake completion.

## 10. Error handling and edge cases

Unknown CRS, invalid/empty/unsupported geometry rejects version with row/feature diagnostics. Transient retries bounded; repeated invalid input does not auto-retry. Source checksum mismatch stops processing.

## 11. Security considerations

Safe generated storage keys, no arbitrary path/URL, size/depth/row/vertex limits, job-scoped service capability, DB fencing, no public Python port and no source-content logging.

## 12. Testing

Planned Pytest+actual PostGIS+Redis: valid transform, swapped axes, batch crash, stale attempt, duplicate delivery, partial visibility and disk/queue failures. Not executed.

## 13. Architectural decisions and trade-offs

[Python ADR](../adr/0003-use-python-for-geographic-ingestion.md), [versioning](../adr/0005-use-dataset-versioning.md), [outbox](../adr/0009-use-bullmq-for-background-jobs.md). Staging costs extra IO but simplifies atomic visibility.

## 14. Knowledge transfer summary

Interview: why outbox? DB commit cannot include Redis. Why fencing in addition to locks? A timed-out process may resume after another process owns the job.

## 15. Hands-on verification

After Phase 4 upload three synthetic valid points; expect retained file, staged attempt and exactly three READY features. Upload invalid latitude 95; expect FAILED, diagnostic row and no authoritative rows. Kill worker mid-batch and confirm safe retry. No execution yet.
