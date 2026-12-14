# Architecture

## Scope

GeoIntel is a resume-scale application for enterprise members to upload geographic datasets, analyse spatial relationships, move proposed points, compare results, and export data. The application is one Next.js frontend, one NestJS API, and one PostgreSQL database with PostGIS. All application code is TypeScript.

```mermaid
flowchart LR
  Browser[Browser] --> Web[Next.js and MapLibre]
  Web --> API[NestJS API]
  API --> DB[(PostgreSQL and PostGIS)]
```

The browser calls `/api/*` on the web origin. Next.js proxies those requests to NestJS. NestJS owns validation, authentication, enterprise authorization, dataset operations, spatial queries, scenarios, and exports. PostGIS owns geographic storage and spatial calculations.

## Feature modules

1. Accounts: email and password, short-lived JWT access tokens, rotating refresh tokens in secure cookies.
2. Enterprises and members: Owner, Admin, Member roles; access checked against current membership in the API.
3. Datasets: point CSV and area GeoJSON ingestion, with small-file limits and explicit coordinate validation.
4. Map: layer display and feature inspection in Next.js.
5. Analysis: generic intersection and proximity checks against selected datasets.
6. Scenarios: proposed point changes stored separately from original features.
7. Exports: original or proposed data as CSV or GeoJSON.

No Python service, Redis, BullMQ, or background worker is part of the current design. Large or slow imports would require revisiting synchronous processing.

## Current implementation

The web app supports account signup and sign-in, enterprise creation, and membership management. PostgreSQL stores accounts, refresh-token records, and enterprise roles. Members can import point CSVs and GeoJSON layers, then view and inspect them in MapLibre. Members can run intersection and proximity checks on their datasets and see matches in MapLibre. Members can save proposed point moves, compare results, and export the complete proposed dataset.
