# Security strategy

Status: PROPOSED; no security controls implemented or tested. This design must be reviewed before Phase 2 authentication implementation.

## Authentication decision and trade-offs
Use an opaque 256-bit random session token in a host-only `__Host-geointel_session` cookie with Secure, HttpOnly, SameSite=Lax and Path=/. Store only SHA-256 token hash in auth_sessions. The raw token is returned only in Set-Cookie, never JSON/localStorage/logs. Proposed idle lifetime 12 hours and absolute lifetime 7 days, configurable; revalidate is_active, revocation and expiry on requests. Throttle last_seen writes without extending past absolute expiry. Login and privilege-sensitive reauthentication issue a new token and revoke the previous session. Logout revokes server state and clears cookie; password change/deactivation revokes all sessions.

Database sessions simplify immediate logout/revocation and membership updates for a same-origin browser application. Cost: a database lookup on requests and server state to maintain. JWT access/refresh tokens would add rotation/reuse handling without a current cross-service client requirement. Thus refresh token handling is **not applicable**; do not implement a fake refresh endpoint. Refreshing a page uses the same valid session. If external API/mobile clients become a requirement, revisit the ADR and model token families explicitly. Session guidance is informed by [OWASP Session Management](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html).

Passwords use Argon2id with parameters calibrated on target hardware, stored algorithm/parameters for rehash, minimum proposed length 12 and bounded input bytes. Never truncate silently. Rate-limit login, registration and recovery by IP and account with generic failures; trust forwarding headers only from the configured entry point. Operator-assisted activation/recovery is proposed until an email delivery mechanism exists. Never label an email verified without proof. Initial bootstrap must be one-time and close after creating the first active owner. No public default admin/password.

## CSRF and browser controls
Cookie sessions require CSRF protection. Use a session-bound synchronizer token, exposed through a same-origin authenticated endpoint and submitted in X-CSRF-Token on mutations. Derive a stable per-session token using HMAC-SHA-256 with a separate CSRF server secret over the raw session token; store its hash with the session at creation. The API can reproduce it from the HttpOnly cookie for GET /auth/csrf without retaining the bearer token in the database. Verify the submitted token against the stored hash with a constant-time comparison. Session rotation changes this token; two tabs retrieving it do not invalidate one another. Require exact configured Origin on unsafe requests; reject missing/untrusted origin for browser mutation routes, including login/register pre-session endpoints. SameSite is defense in depth, not the sole check. Logout is POST. No GET mutates business state. No wildcard credentialed CORS. Escape feature properties when rendering; never treat imported HTML as trusted. Restrict CSP to configured assets/map providers, avoid raw innerHTML, use secure headers and reject arbitrary remote style URLs. A blank basemap permits offline/private operation.

## Authorization matrix (proposed defaults)

| Action | OWNER | ADMIN | ANALYST | VIEWER |
| --- | --- | --- | --- | --- |
| Read org resources; inspect maps/results; export authorized data | Yes | Yes | Yes | Yes |
| Create/update workspace/layers; upload new version; run analysis; edit scenarios | Yes | Yes | Yes | No |
| Archive datasets/workspaces/scenarios; retry operational jobs | Yes | Yes | No | No |
| Add/remove ANALYST or VIEWER; change those roles | Yes | Yes | No | No |
| Grant ADMIN/OWNER, remove owners, change organization settings | Yes | No | No | No |
| Organization archive / explicit future purge | Yes | No | No | No |
| View organization audit history | Yes | Yes | No | No |

Self-profile/session actions require the authenticated user, independent of org role. Last active owner cannot be removed/demoted; serialize on organization row. Adding a member uses an existing exact email, no bulk user enumeration. Admin cannot grant a role above its authority. Sessions contain identity, not a permanently trusted role snapshot. Switching org changes route/query context; server always checks membership for that org.

All tenant APIs use `/organizations/:organizationId/...`; validate org UUID but trust no header/body claim of membership. Look up resources within org and return 404 for foreign/missing identifiers. Every repository call, join, worker load and download includes organization. Composite foreign keys prevent attaching foreign resources but do not protect reads. Phase 2 negative tests must attempt foreign UUIDs on every exposed resource and nested relationship. Analysis workers recheck requester membership/action before execution; downloads always reauthorize. Already-produced authorized records remain organization-owned if the creator leaves.

## Database and internal service trust
Propose separate migrator, API runtime, worker and Python staging roles in the dedicated database. Operator enables PostGIS; runtime roles are not owners/superusers and cannot DDL. Python may read authorized processing context and write staging via narrowly scoped statements; cannot mutate published features, memberships or scenario revisions. NestJS owns finalization. Runtime workers are trusted tenant-spanning processes; explicit query scope is mandatory. RLS is deferred initially to avoid an untested pool/session-context setup, which means a missing read predicate is still a risk. Revisit RLS after explicit transaction context and pool-reset tests, before any broader deployment if required. Do not claim composite FKs alone prevent leaks.

FastAPI has no published host port. Worker calls use internal service authentication plus a short-lived, job/attempt-scoped capability; validate job/version/org/fencing token from PostgreSQL. Do not accept arbitrary file paths, SQL, callbacks or organization IDs as authority. Worker requests and logs omit source content and secrets. Shared service authentication alone does not replace job fencing.

## Files, exports and resource limits
Opaque server-generated storage keys; resolve beneath configured root, forbid traversal, symlinks and user path concatenation. Store originals outside web roots with restrictive permissions; downloads stream after authorization using safe Content-Disposition filenames. Validate extension, content, encoding, size, row/vertex/depth/property limits and supported format. CSV/GeoJSON only initially; no remote URL fetching or archive extraction. KML external resources/Shapefile archives need separate protections before support.

SQL uses bind parameters; allowlist sort/filter fields/operators and cap pagination/bbox/operation radius. Set statement timeouts, queue concurrency and service CPU/memory budgets. Python parsing is untrusted-data work: reject invalid geometry and never eval properties. Avoid full-file GeoDataFrame memory spikes.

CSV export applies RFC-style quoting and prefixes a quote to dangerous text cells (after leading whitespace/control detection) starting =, +, -, @, tab, CR or LF. Typed numeric coordinates remain numbers; imported text resembling a formula is text. Include the sanitization policy in export metadata. GeoJSON preserves property types; WKT is used for non-point CSV geometry. Export downloads need authorization even when a user knows the storage key. Exports expire by policy; source versions do not auto-expire.

## Secrets, logs and operations
Environment validation fails startup on missing secrets/invalid origins/unsafe settings. Example env files contain placeholders only; Docker image layers and tracked files contain no credentials. Read production secrets from local protected files/env injection, rotate with documented procedures. Log request/job/run IDs, tenant ID, operation/status/duration and bounded error codes, not cookies, tokens, passwords, database URLs or complete feature properties. Audit mutations transactionally; audit downloads as authorized-start/completed/failed events rather than falsely recording success before bytes transfer.

Tailscale restricts connectivity, not application authorization. Publish only loopback web entry; Redis, worker, API and processor remain unexposed. Host PostgreSQL accepts only approved local/bridge clients, scoped credentials, and operator-reviewed rules. Backups contain sensitive data and require access controls/encryption and a separate recovery location. No host or firewall changes are authorized by this document.

## Verification gates
Phase 2 proves sessions, CSRF, role rules, deactivation, last-owner concurrency and cross-tenant reads/writes. Phases 3–7 add upload traversal/resource-exhaustion, direct processor access, fenced retries, scenario identity and export injection tests. Phase 11 exercises every resource under two tenants and verifies logs/secrets. Tests are planned, not executed; see [testing](TESTING_STRATEGY.md).
