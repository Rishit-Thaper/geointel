# Dataset upload

Status: PLANNED. No execution path is implemented.

```mermaid
sequenceDiagram
    participant B as Browser
    participant A as API
    participant F as Local storage
    participant D as PostgreSQL
    participant W as Worker relay
    participant Q as BullMQ
    B->>A: Multipart file and CRS mapping with request key
    A->>A: Session, role, limits and upload envelope
    A->>F: Stream temporary bytes and checksum
    A->>F: Atomic final rename
    A->>D: Transaction version, job, outbox and audit
    A-->>B: 202 version and job IDs
    W->>D: Read pending outbox
    W->>Q: Publish deterministic job ID
    W->>D: Mark event published
    B->>A: Poll durable job status
```

Source bytes are retained before the database refers to them. The uploaded filename is metadata, not a path. A duplicate request key/checksum returns the existing version; same key with different data returns 409. A second deliberate upload may create a new version even with the same checksum; never reveal other-tenant duplicate information. Dataset row lock allocates version number safely. Queue failure leaves a recoverable outbox record; failed DB commit leaves an orphan file for delayed reconciliation. UPLOADED/QUEUED never means READY.

See [architecture](../ARCHITECTURE.md), [schema](../DATABASE_SCHEMA.md), [API contract](../API_SPECIFICATION.md) and [testing](../TESTING_STRATEGY.md).
