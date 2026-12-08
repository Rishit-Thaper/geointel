# 0005 — Keep READY dataset versions immutable

Date: 2026-12-07

Status: Accepted user constraint. Nothing implemented by this record.

## Context
Corrected imports and hypothetical scenarios must not erase evidence.

## Decision
Each successful ingestion publishes an immutable version. Corrections create a new version; archive rather than cascade-delete referenced history.

## Alternatives considered
In-place feature updates; full dataset copies per scenario.

## Advantages
Repeatable inputs, provenance and simpler historical comparison.

## Disadvantages
Storage increases and purge requires dependency-aware policy.

## Consequences
DB guards enforce READY immutability; source files/checksums are retained.

## Revisit conditions
A formally reviewed retention/compaction policy preserves required reproducibility.

See [architecture](../ARCHITECTURE.md), [schema](../DATABASE_SCHEMA.md) and [progress](../PROGRESS.md).
