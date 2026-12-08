# Python geographic processor and learning guide

Status: PLANNED. No Python environment, code or dependencies exist.

## 1. Module overview

Parse geographic source data and explain the Python/GIS concepts to a TypeScript developer. This is a planned service, not installed or runnable.

## 2. Responsibilities

Own parsing, CRS/geometry validation, transformations, bounded metadata extraction and fenced staging. NestJS owns authentication, organizations, version lifecycle, queue orchestration and publication; Python never changes authoritative READY data.

## 3. Architecture

FastAPI exposes one internal versioned processing route; Pydantic validates the envelope; format parsers produce typed feature batches; Shapely validates shapes, PyProj normalizes CRS, GeoPandas organizes batches, SQLAlchemy with psycopg writes staging. Choose synchronous CPU-heavy request execution with bounded process/thread concurrency explicitly; an async route alone does not make parsing nonblocking.

## 4. File structure

Proposed structure, no files yet:

```text
services/geo-processor/
  pyproject.toml       project metadata, direct dependencies and test/tool settings
  <lockfile>          reproducible dependency set; format selected in Phase 1
  app/main.py         FastAPI construction and health wiring
  app/api/ingestions.py internal route/envelope only
  app/models.py       Pydantic request/response/diagnostic models
  app/parsers/        CSV and GeoJSON iteration
  app/geometry.py     validation and explicit CRS normalization
  app/staging.py      scoped SQLAlchemy transactions and fencing checks
  app/settings.py     validated service configuration
  tests/             deterministic unit and PostGIS integration fixtures
  README.md          actual setup/commands and service troubleshooting
```

A Python package is a module directory; import paths resemble TypeScript module imports, but virtualenv controls installed dependencies rather than node_modules.

## 5. Code execution flow

See [processing sequence](../data-flows/GEOGRAPHIC_PROCESSING_FLOW.md): authenticated worker call → reload committed attempt context → verify source checksum → iterate rows/features → validate/transform → insert staging batches → return STAGED summary. Worker renews lease and owns finalization; Python checks fencing at each write. No FastAPI BackgroundTasks for durable ingestion.

## 6. Data flow

CSV coordinate columns are explicitly mapped. Example input longitude=77.6, latitude=12.9 with EPSG:4326 produces a Point and an object of remaining attributes; source row ordinal supports stable staging retry. RFC 7946 GeoJSON has lon/lat WGS84; reject unknown legacy CRS rather than guessing. A transformer uses always_xy=True and errcheck=True; validate both input and normalized output. GeoDataFrame is a Pandas table with a geometry column and CRS; Shapely objects represent shapes but do not themselves know a CRS. Never use set_crs to pretend a reprojection occurred.

Batch processing keeps only a bounded number of features/vertices in memory. Pandas read_csv chunks or standard csv iteration are suitable; full GeoJSON json.load is not assumed scalable. A streaming JSON parser may be justified in Phase 4 after a memory measurement. Avoid GeoDataFrame.to_postgis if it adds unwanted driver/GeoAlchemy dependencies; explicit parameterized SQLAlchemy inserts can stage geometry.

## 7. Database interactions

Python role reads the committed processing context and writes ingestion_staging_features only. Use SQLAlchemy transaction context (comparable to a TypeORM transaction callback); exceptions roll back that batch. Unique job+attempt+row makes repeated batch writes deterministic after verifying identical content. Stale attempts may leave isolated rows but cannot publish. No raw string interpolation into SQL, even for geometry/property values.

## 8. API contracts

Internal POST /internal/v1/ingestions/{jobId}/attempts/{attemptToken} uses service auth plus scoped capability; exact JSON and statuses are in API_SPECIFICATION.md. Pydantic plays the role of runtime DTO validation, while Python type hints alone are like TypeScript annotations: helpful to tooling, not sufficient input validation.

## 9. Frontend integration

The browser never calls FastAPI. It reads durable API job status and diagnostics. Python reports bounded counters/messages, not secret file paths or complete rows. No public OpenAPI UI on the internal processor in production.

## 10. Error handling and edge cases

Use explicit exception classes for InputValidationError (permanent), StaleAttempt (stop), StorageError/DatabaseUnavailable (potentially transient). Capture structured row/feature/field/reason without silently repairing. Unknown CRS, invalid topology, nonfinite/unsupported 3D geometry and empty input fail the version. Worker decides retry policy from stable error codes, not string matching.

## 11. Security considerations

Resolve server keys beneath approved root, no arbitrary paths/remote fetching; verify content checksum and capability, row/property/vertex/depth budgets and worker lease. Resource-bound parser execution and least-privilege staging credentials reduce untrusted-file impact. Secrets are settings, not printed config.

## 12. Testing

Pytest fixtures provide small files and temporary DB contexts; parametrization resembles Jest test.each. Unit tests exercise parser/CRS/diagnostic code; actual PostGIS tests check ST_IsValid, SRID, range constraints, batch rollback and stale attempt behavior. Type checking is a separate tool decision in Phase 1, not guaranteed by type hints. No tests executed yet.

After Phase 1 provides pyproject/lock, create a virtualenv using the selected supported interpreter and install the locked dependencies. A virtualenv isolates Python packages similarly to project-local JS dependencies; do not install system-wide packages. Actual commands and executable results belong here once verified.

## 13. Architectural decisions and trade-offs

[Python ADR](../adr/0003-use-python-for-geographic-ingestion.md). Benefits: mature GIS libraries and clear learning boundaries. Costs: cross-language contracts, binary GEOS/PROJ/GDAL packaging and additional runtime. Avoid adding frameworks merely to resemble NestJS; small functions and explicit dependency wiring are enough.

## 14. Knowledge transfer summary

Start with Pydantic envelopes, then one CSV batch, then geometry validation and staging. Python def/return annotations describe types; dataclasses/Pydantic have different purposes, with Pydantic for external validation. Context managers (`with`) acquire/release resources like try/finally. Exceptions propagate to the request boundary and are mapped to stable codes. SQLAlchemy's Engine/pool corresponds roughly to a TypeORM DataSource.

Interview prompts: Why not process all data in a GeoDataFrame? Memory scales with expanded geometry/properties, not just file bytes. Why normalize CRS explicitly? Spatial predicates require compatible coordinates/units. Why a fencing token? Old workers can resume after lease expiry. Why retain source files? Reproduction and diagnostic evidence.

## 15. Hands-on verification

Not runnable in Phase 0. Once Phase 4 exists: use a synthetic three-row CSV with explicit column map and CRS, submit through API, inspect STAGED then READY and count=3. Change latitude to 95 or omit CSV CRS; expect structured 422 diagnostics/FAILED and no authoritative feature rows. Correlate job/attempt in redacted logs. Compare a known projected point to expected normalized coordinates using tolerance, not exact floating equality.
