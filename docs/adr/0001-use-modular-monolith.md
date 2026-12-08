# 0001 — Use a modular monolith with separate worker

Date: 2026-12-07

Status: Accepted constraint; details proposed. Nothing implemented by this record.

## Context
A small self-hosted project needs domain boundaries without a fleet of microservices.

## Decision
Use NestJS API modules, a separate NestJS worker, and one dedicated Python processor; share backend domain infrastructure without sharing app bootstraps.

## Alternatives considered
Independent microservices; one process doing all work.

## Advantages
Fewer operational components; isolated long-running work.

## Disadvantages
API and worker releases remain coupled; one host is a failure domain.

## Consequences
Document ownership and use explicit contracts; do not split modules into services merely for symmetry.

## Revisit conditions
Independent scaling or ownership becomes a demonstrated requirement.

See [architecture](../ARCHITECTURE.md), [schema](../DATABASE_SCHEMA.md) and [progress](../PROGRESS.md).
