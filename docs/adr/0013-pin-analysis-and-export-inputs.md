# 0013 — Pin analysis and export inputs to immutable provenance

Date: 2026-12-07

Status: Proposed; awaiting user review. Nothing implemented by this record.

## Context
An edited scenario must not silently change a prior report or queued export.

## Decision
Record input version IDs/checksums, scenario revision, parameters, rules/build/library versions; persist immutable successful outputs; async streaming exports reference the same effective relation.

## Alternatives considered
Always use current scenario head; recompute historical outputs on read.

## Advantages
Traceable comparisons and stable exports across later edits.

## Disadvantages
History retention and compatibility checks increase storage and code.

## Consequences
Compare like-for-like target/rule inputs; disclose engine-upgrade differences; do not promise byte-identical cross-version recomputation.

## Revisit conditions
Retention requirements demand reviewed archival or version-pinned execution images.

See [architecture](../ARCHITECTURE.md), [schema](../DATABASE_SCHEMA.md) and [progress](../PROGRESS.md).
