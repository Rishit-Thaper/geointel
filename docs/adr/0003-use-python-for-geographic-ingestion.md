# 0003 — Use Python for geographic ingestion

Date: 2026-12-07

Status: Accepted constraint; integration proposed. Nothing implemented by this record.

## Context
GIS parsing and coordinate transformations benefit from the Python spatial ecosystem.

## Decision
FastAPI worker-only interface with GeoPandas/Shapely/PyProj/Pandas, SQLAlchemy/psycopg, bounded batches and attempt-isolated staging.

## Alternatives considered
Parse in Node; a Python queue consumer replacing BullMQ worker.

## Advantages
Clear GIS learning surface; avoids duplicating parsing.

## Disadvantages
Native binary dependencies and an internal contract add complexity.

## Consequences
Python cannot authorize users or publish READY; worker owns fencing/finalization.

## Revisit conditions
The internal request lifecycle becomes a proven operational bottleneck.

See [architecture](../ARCHITECTURE.md), [schema](../DATABASE_SCHEMA.md) and [progress](../PROGRESS.md).
