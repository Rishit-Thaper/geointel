# Scenario analysis and comparison

Status: PLANNED. No execution path is implemented.

```mermaid
sequenceDiagram
    participant B as Browser
    participant A as API
    participant W as Worker
    participant D as PostGIS
    B->>A: Submit analysis with scenario revision r
    A->>D: Persist run with base, targets, parameters and r
    A-->>B: Immutable run ID
    B->>A: Save later edits at r plus 1
    A->>D: Append new revision
    W->>D: Resolve latest delta per key at or before r
    W->>D: Merge base and overrides, execute operation
    W->>D: Persist output and engine metadata
    B->>A: Compare base run and revision r run
    A->>D: Verify compatible targets, parameters and rules
    A-->>B: Before and after modeled exposure counts
```

The current scenario head is never substituted for the run revision. Historical analysis stays stable. Compare runs only if source base, target versions, operation/parameters, filters and rule/engine policy are compatible; otherwise label incompatibility and require a new baseline. Newly added and excluded features change denominator, so reports separate relocated count from added/excluded and show population totals. Missing data remains UNKNOWN.

See [architecture](../ARCHITECTURE.md), [schema](../DATABASE_SCHEMA.md), [API contract](../API_SPECIFICATION.md) and [testing](../TESTING_STRATEGY.md).
