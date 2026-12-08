# 0004 — Use persistent local filesystem storage

Date: 2026-12-07

Status: Accepted user constraint. Nothing implemented by this record.

## Context
A single host should retain original bytes without object-store infrastructure.

## Decision
Storage abstraction with opaque keys, safe roots, atomic rename, source checksums and protected streaming downloads.

## Alternatives considered
MinIO; cloud buckets; storing upload blobs directly in database.

## Advantages
Simple deployment and direct inspection; no paid infrastructure.

## Disadvantages
Database/filesystem consistency and backup coordination are explicit responsibilities.

## Consequences
Reconcile orphan files and take coordinated database/file backups.

## Revisit conditions
Multiple hosts, remote storage requirements or capacity invalidate local storage assumptions.

See [architecture](../ARCHITECTURE.md), [schema](../DATABASE_SCHEMA.md) and [progress](../PROGRESS.md).
