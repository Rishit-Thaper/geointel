# Scenario editing

Status: PLANNED. No execution path is implemented.

```mermaid
sequenceDiagram
    participant U as User
    participant B as Map editor
    participant A as API
    participant D as PostGIS
    U->>B: Drag selected point
    B->>B: Immediate local preview and undo history
    U->>B: Finish drag
    B->>A: Validate proposed point at expected revision
    A->>D: Query modeled constraints with exact target versions
    A-->>B: Modeled flags and provenance
    U->>B: Save changes
    B->>A: Changes, expectedRevision and request key
    A->>D: Lock scenario and verify head revision
    alt Revision matches
        A->>D: Insert immutable revision and deltas, advance head, audit
        A-->>B: New committed revision
    else Concurrent change
        A-->>B: 409 conflict with current revision
    end
```

Unsaved edits live only in local state; undo/redo does not create DB revisions. Send preview requests on drag end rather than every pixel; cancellation and request sequence prevent stale risk responses. Preview is advisory and may be stale when inputs change. A persisted analysis requires a committed revision. Feature-created keys remain stable; base features keep original geometry through immutable joins. Reset unsaved discards local history; saved reset creates a new revision.

See [architecture](../ARCHITECTURE.md), [schema](../DATABASE_SCHEMA.md), [API contract](../API_SPECIFICATION.md) and [testing](../TESTING_STRATEGY.md).
