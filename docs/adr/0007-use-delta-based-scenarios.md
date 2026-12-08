# 0007 — Use append-only scenario revisions and deltas

Date: 2026-12-07

Status: Proposed; awaiting user review. Nothing implemented by this record.

## Context
Mutable deltas would change historical analysis; full copies are unnecessary.

## Decision
One immutable base version; revision 0 base; append full replacement deltas per changed feature; latest event at pinned revision resolves state. Do not duplicate original geometry/properties.

## Alternatives considered
Mutable delta table plus copied run inputs; full dataset snapshot every save.

## Advantages
Stable history, efficient sparse edits, explicit concurrency.

## Disadvantages
Latest-per-feature queries and saved reset semantics require careful tests.

## Consequences
Lock head on save; preserve base; merge before bbox; bind run/export to exact revision; same proposed key uses CREATE replacements.

## Revisit conditions
Long revision chains cause measured read cost warranting immutable checkpoints.

See [architecture](../ARCHITECTURE.md), [schema](../DATABASE_SCHEMA.md) and [progress](../PROGRESS.md).
