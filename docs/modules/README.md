# Module documentation contract

All modules are PLANNED. Initial guides below cover the high-risk designs and label every path/flow unimplemented. Remaining module guides are created when those modules are designed in detail or implemented, not as empty shells claiming functionality.

| Module guide | Status | Implementation phase | Documentation state |
| --- | --- | --- | --- |
| [AUTHENTICATION](AUTHENTICATION.md) | PLANNED | 2 | Initial design present; execution details pending implementation |
| `USER_MANAGEMENT.md` (future document) | PLANNED | 2 | Central architecture/requirements cover scope; create detailed module guide when phase starts |
| [ORGANIZATIONS](ORGANIZATIONS.md) | PLANNED | 2 | Initial design present; execution details pending implementation |
| `RBAC.md` (future document) | PLANNED | 2 | Central architecture/requirements cover scope; create detailed module guide when phase starts |
| `WORKSPACES.md` (future document) | PLANNED | 5 | Central architecture/requirements cover scope; create detailed module guide when phase starts |
| `WORKSPACE_LAYERS.md` (future document) | PLANNED | 5 | Central architecture/requirements cover scope; create detailed module guide when phase starts |
| `DATASETS.md` (future document) | PLANNED | 3 | Central architecture/requirements cover scope; create detailed module guide when phase starts |
| `DATASET_VERSIONING.md` (future document) | PLANNED | 3 | Central architecture/requirements cover scope; create detailed module guide when phase starts |
| `LOCAL_STORAGE.md` (future document) | PLANNED | 3 | Central architecture/requirements cover scope; create detailed module guide when phase starts |
| [GEOGRAPHIC_INGESTION](GEOGRAPHIC_INGESTION.md) | PLANNED | 4 | Initial design present; execution details pending implementation |
| [PYTHON_PROCESSOR](PYTHON_PROCESSOR.md) | PLANNED | 4 | Initial design present; execution details pending implementation |
| `BACKGROUND_JOBS.md` (future document) | PLANNED | 3 | Central architecture/requirements cover scope; create detailed module guide when phase starts |
| `MAP_RENDERING.md` (future document) | PLANNED | 5 | Central architecture/requirements cover scope; create detailed module guide when phase starts |
| `MAP_STATE_MANAGEMENT.md` (future document) | PLANNED | 5 | Central architecture/requirements cover scope; create detailed module guide when phase starts |
| [SPATIAL_ANALYSIS](SPATIAL_ANALYSIS.md) | PLANNED | 6 | Initial design present; execution details pending implementation |
| `GEOGRAPHIC_EDITING.md` (future document) | PLANNED | 7 | Central architecture/requirements cover scope; create detailed module guide when phase starts |
| [SCENARIO_PLANNING](SCENARIO_PLANNING.md) | PLANNED | 7 | Initial design present; execution details pending implementation |
| `INFRASTRUCTURE_INTELLIGENCE.md` (future document) | PLANNED | 8 | Central architecture/requirements cover scope; create detailed module guide when phase starts |
| `ANALYTICS.md` (future document) | PLANNED | 9 | Central architecture/requirements cover scope; create detailed module guide when phase starts |
| [DATA_EXPORT](DATA_EXPORT.md) | PLANNED | 7 | Initial design present; execution details pending implementation |
| `AUDIT_LOGGING.md` (future document) | PLANNED | 2 | Central architecture/requirements cover scope; create detailed module guide when phase starts |

## Required module structure
Each module guide uses these 15 sections:

1. Module overview.
2. Responsibilities.
3. Architecture.
4. File structure.
5. Code execution flow.
6. Data flow.
7. Database interactions.
8. API contracts.
9. Frontend integration.
10. Error handling and edge cases.
11. Security considerations.
12. Testing.
13. Architectural decisions and trade-offs.
14. Knowledge transfer summary.
15. Hands-on verification.

When implementing, replace planned paths with actual files/functions; include module architecture and sequence diagrams, business examples, validation and transformation details, DB constraints/queries/indexes/transactions/deletion/tenant checks, request/response/error examples and job effects. Explain frontend state/interactions, error recovery, authorization/input handling, actual tests/commands/results/limitations, trade-offs, reading/debugging/interview guidance, and manual setup/input/expected API+DB/log/failure steps.

Status meanings: PLANNED = design only; IN_PROGRESS = implementation underway; IMPLEMENTED = code exists but verification incomplete; VERIFIED = implementation, tests and synchronized documentation meet acceptance criteria. A module cannot be VERIFIED because a document or code generator ran. [Progress](../PROGRESS.md) tracks actual state.
