# Development guide and compatibility review

Status: PLANNED. No packages, tools or services were installed. Phase 0 inspected an empty directory with no Git metadata, manifests, lockfiles or .codegraph. Application commands below are acceptance requirements, not existing scripts.

## First development steps after approval
Read AGENTS.md → KT_GUIDE.md → ARCHITECTURE.md → DATABASE_SCHEMA.md → IMPLEMENTATION_PLAN.md. Phase 1 introduces pnpm workspaces and Turborepo, app/service skeletons, shared contracts/backend infrastructure/config, health/env validation, Docker/Compose and CI. Keep business modules out of Phase 1. Initialize Git only if desired/authorized; do not automatically commit or push.

## Dependency compatibility review (2026-12-07)
Read-only local tool observations: Node executable is from v24.14.1; `python3 --version` reports Python 3.9.6. These describe the development session, not the unknown hosting machine, and are not endorsed runtime pins. Mermaid CLI (`mmdc`) was not found on PATH. No exact package versions are selected in this phase. A documentation review is not a resolved, compiled dependency graph. Do not install `latest` and call compatibility proven. Phase 1 must select a supported Node LTS and Python minor with wheels for the actual host/container architecture, resolve and pin direct dependencies, create lockfiles, and run clean installs/builds/tests. Record resolved versions and evidence here then.

| Family | Official evidence reviewed / compatibility concern | Gate before pinning |
| --- | --- | --- |
| Next.js/React | [Installation](https://nextjs.org/docs/app/getting-started/installation) describes current supported runtime and React installation; React/react-dom must align with the selected Next release | Verify package engines and peers, supported Node LTS, SSR/client build, production start and route rewrite |
| NestJS/TypeScript | [Migration guide](https://docs.nestjs.com/migration-guide) currently discusses v12 ESM and CLI/runtime differences; generator defaults must not silently replace requested tests/lint tools | Align all Nest packages; verify TypeScript, decorators, Jest transformer and Node ESM support using exact selected versions |
| pnpm/Turborepo | [pnpm installation](https://pnpm.io/installation), [Turborepo installation](https://turborepo.com/docs/getting-started/installation) are Phase 1 references | Check engines, workspace dependency resolution and deterministic frozen install; pin packageManager |
| Tailwind/shadcn/RHF/Zod | [shadcn install](https://ui.shadcn.com/docs/installation), [RHF resolvers](https://github.com/react-hook-form/resolvers) | Confirm Tailwind/component generation and resolver/Zod peer compatibility; introduce UI dependencies when used |
| MapLibre/Terra Draw | [MapLibre](https://maplibre.org/maplibre-gl-js/docs/), [Terra Draw](https://github.com/JamesLMilner/terra-draw) | Verify adapter peer versions, client-only import, WebGL cleanup, drawing and drag behavior in Phase 5 |
| Zustand/Query/Recharts | [Zustand](https://zustand.docs.pmnd.rs/), [TanStack Query](https://tanstack.com/query/latest/docs/framework/react/overview), [Recharts](https://recharts.org/en-US/) | Verify selected React peers, hydration and browser bundle in phases needing them |
| TypeORM/PostGIS/driver | [TypeORM Postgres driver](https://typeorm.io/docs/drivers/postgres/) and selected host versions still need checking | Explicit migrations, bind parameters, geometry serialization and actual PostGIS integration test |
| BullMQ/Redis | [Idempotent jobs](https://docs.bullmq.io/patterns/idempotent-jobs) supports designing retry-safe effects; queue deduplication is not a database transaction | Verify chosen Redis compatibility, shutdown, stalled-job retry and connection options |
| Python spatial packages | [GeoPandas installation](https://geopandas.org/en/stable/install.html) documents binary GEOS/GDAL/PROJ dependencies and their package constraints | Check Python/OS wheels, resolved GeoPandas/Pandas/Shapely/PyProj/NumPy/pyogrio set; smoke CRS transform and validity |
| FastAPI/Pydantic/SQLAlchemy/psycopg | [FastAPI dependencies](https://fastapi.tiangolo.com/deployment/versions/), [SQLAlchemy psycopg](https://docs.sqlalchemy.org/en/20/dialects/postgresql.html#psycopg) | Select compatible majors, sync/async interface deliberately, transaction test and serialized contract fixture |

Reviewed evidence is limited to the pages actually consulted in Phase 0 (Next installation, Nest migration guide, GeoPandas installation, BullMQ idempotency); other links are references to verify when selecting versions. Avoid copying a documentation site's moving version numbers into a claim that the whole stack is verified. No exact pins are justified yet.

Propose Python standard venv + pyproject.toml and a reproducible locked dependency workflow, tool choice to confirm in Phase 1. Avoid mixing conda/pip-managed binaries. Prefer Linux container wheels compatible with deployment architecture; CI must test that image. Standard Python CSV plus chunked Pandas and per-batch GeoDataFrames are enough for CSV. Large GeoJSON may require a narrowly justified streaming parser (e.g. ijson); benchmark memory before adding it, rather than silently loading the whole FeatureCollection.

## Planned developer command contract
Phase 1 should provide root `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, formatting check and service-specific dev commands, plus documented `python -m pytest` in the processor virtualenv. Root scripts must clearly include or separately invoke Python checks. Test and CI database URLs must point to disposable databases; never fallback to production. Commands are not runnable until manifests/config exist.

Use contracts as request/response authority, generated client for frontend, Pydantic schemas for internal processing with shared JSON fixtures. Keep geospatial SQL colocated with owning backend service, with bind parameter explanations. No cross-package imports into app bootstrap. Add a module README with actual file/function pointers when code exists.

## Debugging and learning
Trace requestId → domain resource ID → job ID → attempt token → Python stage count → published version. Inspect status before searching logs: UPLOADED/QUEUED suggests relay; PROCESSING suggests worker/processor; READY with missing layer suggests workspace/filter/bbox. Use synthetic data and redacted logs. Explain PostGIS query units and source/target direction in code review. See [GIS concepts](GEOSPATIAL_CONCEPTS.md) and [Python guide](modules/PYTHON_PROCESSOR.md).

## Documentation synchronization
For each change update the owning module (15 sections), affected flow, API contract, schema/diagram if applicable, ADR when decision changes and PROGRESS. Explicitly label PLANNED/IN_PROGRESS/IMPLEMENTED/VERIFIED. Planned paths are not clickable file references until created. Phase 0 links point only to existing documents. Do not produce empty placeholder modules that look implemented.
