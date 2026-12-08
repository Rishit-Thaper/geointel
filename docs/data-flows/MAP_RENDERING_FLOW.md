# Map rendering

Status: PLANNED. No execution path is implemented.

```mermaid
sequenceDiagram
    participant U as User
    participant B as Web and MapLibre
    participant A as API
    participant D as PostGIS
    U->>B: Pan or zoom
    B->>B: Debounce, cancel old request and assign sequence
    B->>A: Org, layer, bbox, filter, limit and revision if scenario
    A->>D: Resolve effective features then spatial filter
    D-->>A: Bounded geometry and properties
    A-->>B: FeatureCollection, cursor and snapshot
    B->>B: Ignore stale sequence and update layer source
    U->>B: Select feature
    B->>B: Display escaped properties and provenance
```

Use TanStack Query for remote cache keyed by organization/version/revision/bbox/filter, Zustand for local tool selection and unsaved edits. Never retain one tenant cache as another tenant response after switching. Split wrapped viewports; reject unsupported shapes explicitly. Blank style works without tiles. Optional external basemaps require attribution and may reveal viewport/IP information; core tests use no provider. Map simplification/clustering affects display only.

See [architecture](../ARCHITECTURE.md), [schema](../DATABASE_SCHEMA.md), [API contract](../API_SPECIFICATION.md) and [testing](../TESTING_STRATEGY.md).
