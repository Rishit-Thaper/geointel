# 0006 — Use JSONB for flexible feature properties

Date: 2026-12-07

Status: Accepted baseline; validation proposed. Nothing implemented by this record.

## Context
Different industries have different attributes but share spatial primitives.

## Decision
Generic geometry plus JSONB properties; typed bounded API filters and validated versioned map/layer JSON.

## Alternatives considered
Per-industry tables; entity-attribute-value; unchecked free-form SQL filters.

## Advantages
Flexible imports with fewer migrations.

## Disadvantages
Type discipline, property schema discovery and filter indexing require care.

## Consequences
Preserve original property types; add selective indexes only after query measurements.

## Revisit conditions
Stable domain fields need stronger typed constraints or repeated filters justify projections.

See [architecture](../ARCHITECTURE.md), [schema](../DATABASE_SCHEMA.md) and [progress](../PROGRESS.md).
