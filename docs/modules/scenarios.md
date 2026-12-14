# Scenarios

Open Scenarios in the enterprise sidebar, name a scenario, and choose a base dataset. Select a point, drag the blue marker or enter coordinates, then click Save location. The Original and Proposed buttons switch between the two geometries. Use original coordinates and save to reset a point.

GeoIntel stores the base dataset ID and only the moved coordinates. The API combines saved moves with original features when reading a scenario. Undoing a move removes its saved override. Other features and their properties remain part of the proposal. Polygon editing is outside this phase.

Choose a reference dataset and either Intersection or Proximity. Both results use the same spatial operation, reference, and distance. The comparison shows match counts and the names of features that start or stop matching. The two queries run in one transaction while the scenario is locked against edits. A comparison is computed on request.

| Method | Route suffix under `/api/enterprises/:id/scenarios` |
|---|---|
| GET, POST | `/` to list or create |
| GET | `/:scenarioId/features` |
| PATCH | `/:scenarioId/features/:featureId` |
| POST | `/:scenarioId/compare` |

Current enterprise members can create, read, and edit its scenarios. The API checks the enterprise, base dataset, feature membership, and reference dataset before applying the operation.
