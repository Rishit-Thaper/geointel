# 0008 — Use MapLibre with bounded GeoJSON loading

Date: 2026-12-07

Status: Accepted baseline; provider unresolved. Nothing implemented by this record.

## Context
The UI needs professional interactive GIS controls without premature rendering dependencies.

## Decision
MapLibre primary renderer; Terra Draw when drawing is introduced; viewport pagination and explicit layer styles. Blank offline basemap initially; optional providers configured with attribution.

## Alternatives considered
deck.gl immediately; proprietary map SDK; full dataset in browser.

## Advantages
Focused stack and measurable incremental optimization.

## Disadvantages
WebGL/client lifecycle and basemap licensing still need attention.

## Consequences
Keep display geometry separate from authoritative geometry; only add tiles/deck.gl after benchmarks.

## Revisit conditions
Measured rendering limits cannot be met with viewport loading/clustering/simplification.

See [architecture](../ARCHITECTURE.md), [schema](../DATABASE_SCHEMA.md) and [progress](../PROGRESS.md).
