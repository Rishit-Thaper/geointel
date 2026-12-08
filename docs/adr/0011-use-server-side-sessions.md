# 0011 — Use opaque database-backed browser sessions

Date: 2026-12-07

Status: Proposed; awaiting review before Phase 2. Nothing implemented by this record.

## Context
The initial client is a same-origin browser with immediate logout/role changes.

## Decision
auth_sessions stores token hashes and expiry/revocation; secure HttpOnly cookie, CSRF/Origin defenses and Argon2id passwords; no refresh-token table.

## Alternatives considered
JWT access/rotating refresh token families; localStorage bearer tokens.

## Advantages
Simple revocation and no stale embedded membership claims.

## Disadvantages
Server lookup per request and CSRF management.

## Consequences
Registration/activation/recovery defaults require review; do not claim email verification.

## Revisit conditions
External/mobile clients or federation introduce a concrete token requirement.

See [architecture](../ARCHITECTURE.md), [schema](../DATABASE_SCHEMA.md) and [progress](../PROGRESS.md).
