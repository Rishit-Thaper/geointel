# Authentication

Status: PLANNED. No execution path is implemented.

```mermaid
sequenceDiagram
    participant B as Browser
    participant A as NestJS API
    participant D as PostgreSQL
    B->>A: Login with Origin and credentials
    A->>A: Rate limit and verify password
    A->>D: Check active user and store session token hash
    A-->>B: Secure HttpOnly session cookie
    B->>A: Get session-bound CSRF token
    A-->>B: CSRF token
    B->>A: Mutation with cookie, Origin and CSRF
    A->>D: Validate live session and membership
    A-->>B: Authorized response
    B->>A: POST logout
    A->>D: Revoke session
    A-->>B: Clear cookie
```

A random browser token maps to a server-side hash; roles are checked against current membership, not trusted from browser state. Same-origin routes share the secure cookie. Failed login responses avoid account enumeration. Logout/recovery/deactivation invalidate server state. No worker, Python, Redis job or file storage participates in authentication. See SECURITY.md for lifetimes, CSRF and activation policy.

See [architecture](../ARCHITECTURE.md), [schema](../DATABASE_SCHEMA.md), [API contract](../API_SPECIFICATION.md) and [testing](../TESTING_STRATEGY.md).
