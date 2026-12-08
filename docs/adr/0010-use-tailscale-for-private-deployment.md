# 0010 — Use Tailscale Serve for private HTTPS

Date: 2026-12-07

Status: Accepted user constraint. Nothing implemented by this record.

## Context
The system is self-hosted and should not publish data services publicly.

## Decision
One tailnet HTTPS entry to loopback web; same-origin API routing; private internal services and host PostgreSQL.

## Alternatives considered
Public ingress; Tailscale Funnel; separate browser API origin.

## Advantages
Private access, secure browser cookies, simpler origin model.

## Disadvantages
Tailnet enrollment/HTTPS and host routing remain operator responsibilities.

## Consequences
Application authentication and tenant authorization still required; backup target and host details are unknown.

## Revisit conditions
Approved access requirements extend beyond the tailnet.

See [architecture](../ARCHITECTURE.md), [schema](../DATABASE_SCHEMA.md) and [progress](../PROGRESS.md).
