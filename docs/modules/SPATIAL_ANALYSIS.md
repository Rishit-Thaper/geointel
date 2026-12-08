# Spatial Analysis

Status: PLANNED. Phase 0 design only.

## 1. Module overview

Answer reusable proximity, intersection, containment, buffer and region aggregation questions; industry rules build on these primitives.

## 2. Responsibilities

API validates/pins inputs and operation parameters; worker runs scoped PostGIS queries and publishes results; no geometry recomputation in the browser is authoritative.

## 3. Architecture

API run request → DB/outbox → worker → SQL → immutable results → map/table. Python is not required for ordinary PostGIS analysis.

## 4. File structure

Planned packages/backend-core/src/analysis/ SQL/services, API analysis controller and worker handler; paths not implemented.

## 5. Code execution flow

See [spatial analysis](../data-flows/SPATIAL_ANALYSIS_FLOW.md) and [scenario analysis](../data-flows/SCENARIO_ANALYSIS_FLOW.md). Claim run, resolve immutable effective inputs, execute, atomically publish.

## 6. Data flow

Input version IDs, parameters and optional scenario revision become persisted provenance. Output classification distinguishes matched/unmatched; generated buffers and regional counts have their own result identity.

## 7. Database interactions

analysis_runs/results reference versions/workspace/revision. ST_DWithin geography uses metres; ST_Covers includes boundary; EXISTS avoids duplicate asset counts. Result visibility requires successful run status.

## 8. API contracts

POST /analysis is asynchronous; GET run/results returns status, input snapshot and bounded rows. Boundary policy and distanceMetres are validated per operation.

## 9. Frontend integration

Panel selects input layers, parameters and explicit scenario revision. Results show provenance, units, matched/unmatched counts and warnings. Existing run is never silently recomputed at head.

## 10. Error handling and edge cases

Wrong input geometry types/unsupported extent = 422; not READY = 409; no matches is valid completed output; unknown risk data is not zero risk.

## 11. Security considerations

Every input belongs to the org, scenario belongs to workspace and base matches source. Parameterized SQL, bounded radii/filters, statement timeout and run fencing.

## 12. Testing

Planned real PostGIS tests for boundary points, metre thresholds, duplicates/overlaps, generated shapes, tenant joins, retries and stable revision inputs. Not executed.

## 13. Architectural decisions and trade-offs

[Pinned input ADR](../adr/0013-pin-analysis-and-export-inputs.md). Persisting outputs costs storage but prevents later engine/data edits rewriting history. Index choices require EXPLAIN evidence.

## 14. Knowledge transfer summary

Interview: COVERS versus CONTAINS for a point on a region border? Covers includes it; contains does not. Why geography? Metre distances on earth, not longitude degrees.

## 15. Hands-on verification

After Phase 6 run the unit-square synthetic fixture: intersection/covers match inside+boundary; strict contains only inside. Inspect run parameters and result counts. Deliberately pass a foreign version and expect 404. Not runnable yet.
