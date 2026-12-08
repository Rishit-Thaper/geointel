# Spatial analysis

Status: PLANNED. No execution path is implemented.

```mermaid
sequenceDiagram
    participant B as Browser
    participant A as API
    participant D as PostGIS
    participant W as Worker
    participant Q as BullMQ
    B->>A: Operation, versions, parameters and request key
    A->>D: Validate membership and immutable inputs
    A->>D: Transaction run, input metadata, outbox and audit
    A-->>B: 202 run ID
    W->>D: Relay outbox intent
    W->>Q: Publish analysis job
    Q->>W: Deliver run ID
    W->>D: Claim fenced lease and execute spatial query
    W->>D: Atomically publish result rows and summary
    B->>A: Poll run and read paginated result layer
    A-->>B: Stored results and exact execution metadata
```

Operation parameters choose metre-based geography or validated projected queries. Intersection/proximity classifications use EXISTS to avoid duplicate source counts. Aggregation retains per-region counts and overlap information. Generated buffers have result identity without a base feature requirement. Partial output is hidden until run SUCCEEDED. Failures preserve structured error and do not mutate source versions. Python is not in the ordinary PostGIS analysis path.

See [architecture](../ARCHITECTURE.md), [schema](../DATABASE_SCHEMA.md), [API contract](../API_SPECIFICATION.md) and [testing](../TESTING_STRATEGY.md).
