# 0002 — Use existing host PostgreSQL and PostGIS

Date: 2026-12-07

Status: Accepted user constraint. Nothing implemented by this record.

## Context
The host already provides or will enable PostGIS; geographic relations belong near indexed data.

## Decision
Dedicated geointel database and roles, explicit TypeORM migrations, parameterized spatial SQL; no default production DB container.

## Alternatives considered
Managed database; per-industry feature tables; in-memory geographic joins.

## Advantages
Transactional integrity, mature spatial functions and one durable state store.

## Disadvantages
Host connectivity/extension administration needs operator input; migrations require care.

## Consequences
Actual PostGIS integration tests and composite constraints are mandatory; runtime roles cannot auto-create extensions.

## Revisit conditions
Host constraints prevent safe deployment or measured scale exceeds the single-host design.

See [architecture](../ARCHITECTURE.md), [schema](../DATABASE_SCHEMA.md) and [progress](../PROGRESS.md).
