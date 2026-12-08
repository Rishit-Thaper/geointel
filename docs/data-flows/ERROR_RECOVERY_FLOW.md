# Error recovery

Status: PLANNED. No execution path is implemented.

```mermaid
flowchart TD
    Intent[Durable database intent] --> Relay[Outbox relay]
    Relay --> Queue[Queue publication]
    Queue --> Claim[Claim fenced attempt]
    Claim --> Execute[Stage or compute output]
    Execute --> Publish[Atomic database publication]
    Publish --> Done[Completed immutable output]
    Relay -->|Redis unavailable| Retry[Bounded backoff and reconciliation]
    Claim -->|Worker dies| Lease[Expired lease]
    Execute -->|Transient failure| Retry
    Execute -->|Invalid input| Failed[FAILED with diagnostics]
    Lease --> Retry
    Retry --> Claim
    Publish -->|Duplicate delivery| Check[Return existing success]
    Files[Unreferenced temp or final files] --> GC[Delayed reference-checked cleanup]
```

Filesystem/DB/queue failures require specific recovery, not a claim of exactly-once delivery:

| Failure window | Recovery / invariant |
| --- | --- |
| Upload interrupted before rename | Delete expired temp file after proving inactive; no version visible |
| File renamed, DB transaction fails | Retain orphan through grace period; reconciliation checks storage key references before cleanup |
| DB commits, Redis publication fails | Unpublished outbox event is retried; upload/job remains discoverable |
| Queue accepts, published marker write fails | Republish deterministic job ID; durable claim/idempotency prevents duplicate effects |
| Redis loses already-published tasks | Reconciler re-enqueues nonterminal DB jobs without live leases; outbox published_at alone is insufficient |
| Worker/Python interrupted | Expire lease, increment fencing token, isolate old staging; old handler cannot finalize |
| All rows staged, finalization fails | No READY state; retry finalization only with valid lease or restart under new fenced attempt |
| Commit succeeds, queue acknowledgement fails | Reload job, observe SUCCEEDED, return success without reinserting rows |
| Export rename succeeds, DB completion fails | Reconcile file using job/attempt/checksum; not downloadable until completion committed |
| Validation fails | Mark FAILED with bounded errors; retry unchanged invalid content is not automatic |
| Retry budget exhausted | FAILED, recorded attempts/errors; authorized operator retry required |

Proposed automatic retry budget: 3 attempts with exponential backoff and jitter for transient errors only. Manual retry records actor/reason and starts a new fenced attempt; it never mutates READY versions. Cleanup must not race active readers/writers; terminal-attempt checks, leases and a grace period precede deletion. Logs link request/job/attempt IDs without secrets. Fault-injection tests must prove each window before claiming recovery implemented.

See [architecture](../ARCHITECTURE.md), [schema](../DATABASE_SCHEMA.md), [API contract](../API_SPECIFICATION.md) and [testing](../TESTING_STRATEGY.md).
