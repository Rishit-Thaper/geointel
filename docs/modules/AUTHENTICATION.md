# Authentication

Status: PLANNED. Phase 0 design only.

## 1. Module overview

Give users a revocable identity for a private browser application. Registration, profile and activation behavior are proposed; no login implementation exists.

## 2. Responsibilities

Own credential verification, active status, session creation/revocation and self-profile actions. Organization membership/roles are evaluated by the organizations boundary, not embedded permanently in tokens.

## 3. Architecture

Proposed NestJS controller → identity service → user/session repository; browser uses same-origin cookie. No worker/Python dependency.

## 4. File structure

Planned apps/api/src/modules/auth/ holds transport; packages/backend-core/src/auth/ holds shared identity policy; apps/web/src/app/login/ and register/ hold UI. These paths do not exist yet.

## 5. Code execution flow

See [authentication sequence](../data-flows/AUTHENTICATION_FLOW.md). Proposed: validate Origin/rate limit → verify Argon2id password → check active user → insert hashed session → Set-Cookie → validate session/membership on later requests.

## 6. Data flow

Credentials enter only login/register HTTPS bodies. Raw random session token travels only in secure cookie; database stores its hash. Logout records revocation; inactive/expired sessions stop at guard.

## 7. Database interactions

users and auth_sessions; unique normalized email/token hash; transaction for user/session changes; password change revokes all sessions. Tokens are high-entropy, unlike passwords, so fast SHA-256 hashing is appropriate for session lookup.

## 8. API contracts

See [identity routes](../API_SPECIFICATION.md). Login returns profile plus cookie, not bearer token JSON. Profile excludes password hashes. No refresh endpoint with opaque sessions.

## 9. Frontend integration

Forms use shared validation; errors avoid account enumeration; protected pages query current session and redirect when expired. Never put auth tokens in Zustand/localStorage.

## 10. Error handling and edge cases

Expired/revoked/inactive = 401; wrong CSRF/role = 403; account recovery and activation are operator-assisted pending policy review. Never imply email verification.

## 11. Security considerations

HttpOnly/Secure/SameSite cookie, session-bound CSRF and exact Origin checks; brute-force limits; least-privilege DB; secret-redacted logs. Review SECURITY.md before implementation.

## 12. Testing

Planned Jest/DB/Playwright: hash verification, invalid login, cookie flags, expiry, logout, password/deactivation revocation and CSRF. Not executed.

## 13. Architectural decisions and trade-offs

[Session ADR](../adr/0011-use-server-side-sessions.md): easier revocation than JWT, but database request cost and CSRF responsibility. Exact lifetimes are configurable proposals.

## 14. Knowledge transfer summary

Read SECURITY.md first. Interview: why hash a session token? A database leak should not expose usable bearer credentials. Why no refresh token? The chosen server session can be expired/revoked directly.

## 15. Hands-on verification

Not runnable yet. After Phase 2: register/activate synthetic account, login, GET profile, POST logout, then retry old cookie expecting 401. Inspect session revoked_at and redacted request IDs, never raw cookies.
