# 0009 — Use BullMQ with a PostgreSQL outbox and fencing

Date: 2026-12-07

Status: Accepted queue constraint; reliability design proposed. Nothing implemented by this record.

## Context
Filesystem, PostgreSQL and Redis cannot participate in one atomic application transaction.

## Decision
Persist job/outbox intent with domain state; relay deterministic IDs; lease/fence attempts; stage then publish atomically; reconcile lost queue delivery.

## Alternatives considered
Direct enqueue only; exactly-once delivery assumption; Kafka.

## Advantages
Recoverable intent and duplicate-safe effects on a small stack.

## Disadvantages
Extra tables/reconciliation and careful failure tests.

## Consequences
Published outbox marker alone is not recovery after Redis loss; scan nonterminal jobs too.

## Revisit conditions
Measured throughput or operational requirements make the current relay inadequate.

See [architecture](../ARCHITECTURE.md), [schema](../DATABASE_SCHEMA.md) and [progress](../PROGRESS.md).
