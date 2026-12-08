# Organization onboarding

Status: PLANNED. No execution path is implemented.

```mermaid
sequenceDiagram
    participant B as Browser
    participant A as API
    participant D as PostgreSQL
    B->>A: Create organization with name, slug, industry
    A->>D: Check active session
    A->>D: Begin transaction
    A->>D: Insert organization and OWNER membership
    A->>D: Insert audit event
    A->>D: Commit
    A-->>B: Organization and owner role
    B->>B: Select org route and clear previous org cache
```

Org creation must be atomic: failure cannot leave an ownerless organization. A duplicate canonical slug returns 409. Switching organizations never bypasses server membership checks. Adding/removing roles locks the organization for the last-owner invariant. Redis, files and Python are not involved.

See [architecture](../ARCHITECTURE.md), [schema](../DATABASE_SCHEMA.md), [API contract](../API_SPECIFICATION.md) and [testing](../TESTING_STRATEGY.md).
