# Scenario and data export

Status: PLANNED. No execution path is implemented.

```mermaid
sequenceDiagram
    participant B as Browser
    participant A as API
    participant D as PostGIS
    participant W as Worker
    participant F as Local storage
    B->>A: Export kind, exact version or revision, format and filters
    A->>D: Transaction export snapshot, outbox and audit
    A-->>B: 202 export ID
    W->>D: Claim job and authorize requester
    W->>D: Open bounded cursor on immutable effective relation
    loop Batches
        D-->>W: Unchanged, modified and added effective features
        W->>F: Stream encoded GeoJSON or sanitized CSV to temp file
    end
    W->>F: Finalize file and checksum
    W->>D: Publish completed export metadata
    B->>A: Authorized download request
    A->>D: Recheck membership and expiry
    A->>F: Stream final attachment
    A-->>B: Complete proposed dataset
```

Exclude DELETE keys; include unchanged base rows even outside the original viewport unless explicit filters were requested. Scenario export always pins revision. GeoJSON preserves geometry and properties in EPSG:4326. CSV has reserved feature_id, longitude, latitude, geometry_wkt and properties_json columns: point coordinates use effective geometry, nonpoint geometry uses WKT, and properties_json preserves arbitrary properties without colliding with reserved names. Optional human-readable property columns use a documented prefix and formula sanitization. Discover columns from recorded property schema before streaming, not by buffering all features. Expired output can be regenerated from retained immutable inputs. Partial files are never downloadable.

See [architecture](../ARCHITECTURE.md), [schema](../DATABASE_SCHEMA.md), [API contract](../API_SPECIFICATION.md) and [testing](../TESTING_STRATEGY.md).
