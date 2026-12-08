# GeoIntel

A proposed self-hosted geospatial intelligence and spatial scenario planning platform.

**Status: Phase 0 planning deliverables prepared; awaiting user review and approval. No application is implemented or runnable.** The workspace was empty on 2026-12-07: no source, manifests, lockfiles, Git metadata or CodeGraph index existed. No host/database configuration was inspected or changed.

The intended workflow is **Upload → Process → Visualize → Analyse → Identify Risks → Propose Changes → Reanalyse → Compare → Export**. Synthetic renewable energy assets demonstrate industry-independent capabilities.

## Start here

1. [Knowledge transfer guide](docs/KT_GUIDE.md): reading order and system walkthrough.
2. [Product requirements](docs/PRODUCT_REQUIREMENTS.md): scope and unresolved choices.
3. [Architecture](docs/ARCHITECTURE.md): responsibilities and service boundaries.
4. [Database design](docs/DATABASE_SCHEMA.md): proposed constraints and revisions.
5. [Implementation plan](docs/IMPLEMENTATION_PLAN.md): phase gates and acceptance criteria.
6. [Progress](docs/PROGRESS.md): verified work and next task.

Other references: [API](docs/API_SPECIFICATION.md), [security](docs/SECURITY.md), [testing](docs/TESTING_STRATEGY.md), [development](docs/DEVELOPMENT_GUIDE.md), [deployment](docs/DEPLOYMENT.md), [GIS concepts](docs/GEOSPATIAL_CONCEPTS.md), [ADRs](docs/adr/README.md), [flows](docs/data-flows/README.md), [module documentation](docs/modules/README.md), [Eraser ERD](docs/diagrams/database.eraser).

## Proposed stack
Next.js, React, TypeScript, Tailwind/shadcn, MapLibre, Terra Draw, Zustand, TanStack Query, React Hook Form, Zod and Recharts; NestJS/TypeORM; Python/FastAPI/GeoPandas/Shapely/PyProj/Pandas/SQLAlchemy; PostgreSQL/PostGIS; Redis/BullMQ; Docker Compose and Tailscale. Dependencies will be introduced only in the phase that needs them. No versions are pinned yet; [compatibility review](docs/DEVELOPMENT_GUIDE.md) records the checks still required.

## Running and contributing
There are no install, start, migration or test commands yet. Do not run invented scaffolding commands against this planning-only repository. Read [AGENTS.md](AGENTS.md) before changes. Phase 1 adds service scaffolding, configuration validation, health checks, CI and test foundations, without business modules, after approval. No automatic commits or pushes.

All database, API, deployment and workflow examples in these documents are proposed designs, not evidence of implemented behavior. SQL examples are explanatory and have not been executed.
