# Geographic processing

Status: PLANNED. No execution path is implemented.

```mermaid
sequenceDiagram
    participant Q as BullMQ
    participant W as Worker
    participant D as PostgreSQL
    participant P as FastAPI processor
    participant F as Local storage
    Q->>W: Deliver job ID
    W->>D: Claim lease and increment attempt fencing token
    W->>P: Authenticated job-scoped processing request
    P->>D: Validate current attempt and version
    P->>F: Read source and verify checksum
    loop Bounded batches
        P->>P: Parse, validate and normalize to EPSG 4326
        P->>D: Write fenced staging rows and progress
        W->>D: Renew current attempt lease
    end
    P-->>W: STAGED count, bounds and diagnostics
    W->>D: Lock and verify lease in transaction
    W->>D: Publish features, metadata, READY and SUCCEEDED
    W->>D: Commit and audit
    W->>Q: Acknowledge delivery
```

Python never publishes READY or authorizes memberships. Invalid input rejects the entire version; staged rows are not user-visible. Worker finalization is atomic and rechecks fencing token, expected staged count, geometry constraints and checksum. A lost HTTP response can trigger retry, but stale attempts cannot publish. Parsing errors are permanent until a new corrected version; transient failures retry with a bounded backoff. READY is terminal for content.

See [architecture](../ARCHITECTURE.md), [schema](../DATABASE_SCHEMA.md), [API contract](../API_SPECIFICATION.md) and [testing](../TESTING_STRATEGY.md).
