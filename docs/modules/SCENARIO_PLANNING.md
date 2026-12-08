# Scenario Planning

Status: PLANNED. Phase 0 design only.

## 1. Module overview

Explore hypothetical asset changes while preserving imported evidence. Initial scenarios use one base version and point geometry edits.

## 2. Responsibilities

Own append-only revisions, feature delta provenance, optimistic save concurrency and effective reads. Browser owns unsaved history; analysis/export own derived outputs.

## 3. Architecture

Map edit store → drag-end validation → revision save transaction → effective-feature SQL shared by map/analysis/export. Original coordinates remain accessible through base joins.

## 4. File structure

Planned backend-core scenarios resolver/services, API controllers, web scenario editor/store; actual code/functions do not exist.

## 5. Code execution flow

See [editing](../data-flows/SCENARIO_EDITING_FLOW.md), [analysis](../data-flows/SCENARIO_ANALYSIS_FLOW.md) and [export](../data-flows/DATA_EXPORT_FLOW.md). No runtime flow yet.

## 6. Data flow

Revision 0 equals base. Save r+1 stores replacement geometry/properties only for changed keys. Latest delta at requested revision overrides base; deletion suppresses it. Filter viewport after resolution.

## 7. Database interactions

scenarios, scenario_revisions, scenario_feature_changes and immutable dataset_features. Unique revision/key, composite base-feature FK, row lock and expectedRevision prevent silent overwrite. Saved reset adds inverse deltas, never deletes history.

## 8. API contracts

Save requires Idempotency-Key and expectedRevision; returns new revision or 409. Proposed-only keys use CREATE replacements; DELETE of an added key requires prior CREATE. Validate-location returns advisory modeled flags.

## 9. Frontend integration

Local undo/redo stack applies to unsaved changes; unsaved badge and explicit save/reset. Before/after overlay distinguishes original/proposed geometry and excluded features. Prevent stale preview response overwrite.

## 10. Error handling and edge cases

Moved into/out of bbox, created/excluded/restored identities, invalid point, key collision, archived scenario and concurrent changes have explicit tests. Failed saves retain local draft for review.

## 11. Security considerations

Current role verified on every mutation; base/revision/org consistency enforced. Never mutate original rows. Source rows and retained history cannot be purged silently.

## 12. Testing

Planned SQL regression: base inside moves out, outside moves in, later moves out again, excluded/new feature, old revision export, parallel saves and repeated request keys. Not executed.

## 13. Architectural decisions and trade-offs

[Delta ADR](../adr/0007-use-delta-based-scenarios.md) avoids full copies/original duplication but introduces latest-per-key queries. Consider checkpoints only after profiling.

## 14. Knowledge transfer summary

Interview: why filter after merge? Filtering base first misses an outside point moved in and can show stale inside positions. Why pin revision? A run needs a stable experiment input.

## 15. Hands-on verification

After Phase 7 load the viewport fixture, relocate across bounds, add/exclude, save, compare revision 0/1 and export complete dataset. Verify base SQL rows/checksum unchanged, changes only in delta tables. No executable feature exists yet.
