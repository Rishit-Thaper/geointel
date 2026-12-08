# Workspace loading

Status: PLANNED. No execution path is implemented.

```mermaid
sequenceDiagram
    participant B as Browser
    participant A as API
    participant D as PostgreSQL
    B->>A: GET org workspace
    A->>D: Membership and scoped workspace/layer read
    D-->>A: Map config, ordered layers and version IDs
    A-->>B: Validated configuration and lock version
    B->>B: Restore center, zoom, bearing, pitch and tools
    B->>A: Request bounded viewport features for visible layers
    A->>D: READY version and tenant-scoped spatial queries
    A-->>B: GeoJSON pages and truncation metadata
```

Layer style/filter settings describe display, never mutate dataset geometry. Missing/archived versions produce a visible layer warning, not silent substitution with a newer dataset version. Lock version protects saved map and layer edits. Python/queue are absent during normal map reads; ingestion completed earlier.

See [architecture](../ARCHITECTURE.md), [schema](../DATABASE_SCHEMA.md), [API contract](../API_SPECIFICATION.md) and [testing](../TESTING_STRATEGY.md).
