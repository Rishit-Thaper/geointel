# Data Export

Status: PLANNED. Phase 0 design only.

## 1. Module overview

Produce complete, authorized CSV/GeoJSON copies of original, filtered, analysis or proposed scenario data without buffering the whole dataset.

## 2. Responsibilities

API authorizes source/download and records job; worker snapshots references, streams encodings and publishes a finalized local file. Storage abstraction controls keys and expiry.

## 3. Architecture

Export request → outbox/BullMQ → worker database cursor → temp file → rename → completed metadata → authenticated download. See [sequence](../data-flows/DATA_EXPORT_FLOW.md).

## 4. File structure

Planned backend-core exports/storage services, worker export handler and API download controller; no files/functions implemented.

## 5. Code execution flow

Resolve exclusive source kind and immutable IDs, claim fenced job, reauthorize requester, stream effective rows, finalize checksum/file, commit completion. Download rechecks membership and expiry.

## 6. Data flow

Point CSV longitude/latitude derive from effective geometry. Nonpoint CSV uses geometry_wkt; properties_json preserves arbitrary properties. GeoJSON preserves geometry/properties types. Default full scenario export has no implicit viewport filter.

## 7. Database interactions

export_jobs references version/scenario revision/run; outbox/audit record lifecycle. Read immutable rows with bounded cursor; source union excludes DELETE. Publish completion only after final bytes exist.

## 8. API contracts

POST /exports returns 202; GET status polls; download streams attachment, 409 pending, 410 expired. Idempotency key binds source/format/filter body.

## 9. Frontend integration

Choose format, full versus explicit filtered scope, show exact revision and estimated/actual rows, progress and expiry. Do not offer inaccessible raw file URLs.

## 10. Error handling and edge cases

Disk-full/cancellation leaves unpublished temp file; stale worker cannot publish; file rename without DB completion is reconciled. Missing source/version should never fall back to current head.

## 11. Security considerations

Tenant authorization at request/execution/download; path protection; spreadsheet formula sanitization for text; bounded nested properties and escaping; no sensitive properties dumped into logs.

## 12. Testing

Planned encoding unit tests, real cursor integration, effective geometry/count checks, nonpoint WKT, dangerous cells, slow consumer and expired/foreign download. Not executed.

## 13. Architectural decisions and trade-offs

[Export provenance ADR](../adr/0013-pin-analysis-and-export-inputs.md) chooses background files for predictable resource use and retry. Retaining metadata enables regeneration after file expiry.

## 14. Knowledge transfer summary

Interview: why stream? Memory should track batch size, not dataset size. Why not use current map features? It omits unchanged/offscreen assets and may mix unsaved changes.

## 15. Hands-on verification

After Phase 7/9 export synthetic revision 1; verify unchanged+modified+created−excluded count and moved coordinates, parse GeoJSON, open CSV safely and try a foreign user download. No export endpoint exists now.
