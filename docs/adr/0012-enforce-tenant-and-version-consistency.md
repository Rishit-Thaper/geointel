# 0012 — Enforce tenant and version consistency in application and database

Date: 2026-12-07

Status: Proposed; awaiting user review. Nothing implemented by this record.

## Context
An org UUID on top-level tables alone cannot protect nested references.

## Decision
Explicit org-scoped reads and guards plus composite FKs through workspace/version/scenario/run relationships; runtime least-privilege roles. RLS deferred initially with documented missing-read-predicate risk.

## Alternatives considered
UUID-only FKs; frontend-only roles; untested RLS context pooling.

## Advantages
Prevents invalid associations; keeps authorization visible and testable.

## Disadvantages
Composite keys add verbosity; read isolation still depends on correct server queries.

## Consequences
Two-tenant negative tests for every API/worker/download; evaluate RLS before broader exposure if policy requires.

## Revisit conditions
Broader deployment, audit requirements or evidence of query-scope mistakes calls for tested RLS.

See [architecture](../ARCHITECTURE.md), [schema](../DATABASE_SCHEMA.md) and [progress](../PROGRESS.md).
