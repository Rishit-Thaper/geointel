# Spatial analysis

Select a source dataset, a reference dataset, and an operation in the enterprise map. Matches are source features that pass the check against at least one reference feature. Each source feature counts once.

| Operation | PostGIS query | Meaning |
|---|---|---|
| Intersection | `ST_Intersects` | The two geometries share a point. Boundary touches count. |
| Proximity | `ST_DWithin` on `geography` | The minimum distance between geometries is within the selected threshold in metres. |

`POST /api/enterprises/:id/analysis` accepts `sourceDatasetId`, `targetDatasetId`, and `operation` (`intersection` or `proximity`). Proximity also takes `distanceMeters` from 1 to 1,000,000. The response includes the operation, dataset IDs, source feature count, and matching source feature IDs.

The Accounts guard verifies the access token. `analysis.service.ts` checks current membership and verifies that both datasets belong to the requested enterprise before running the spatial query. Migration 004 adds a GiST expression index for proximity queries. Queries time out after eight seconds. Results are calculated on request.

MapLibre highlights the returned IDs in yellow. The panel shows the matched and total feature counts. Clear results to restore normal styling.

For a demo, upload `solar-sites.csv` and `reference-areas.geojson`, then run intersection with the solar sites as the source. Two of the three sites match. Upload `maintenance-centres.csv` and run proximity at 5,000 metres for a distance check. Findings describe the selected datasets and rules.

The Spatial Analysis page requires two distinct datasets and disables the source dataset in the reference dropdown. Layer checkboxes control display only.

## Background analysis

Set `REDIS_URL` to enable the BullMQ worker. **Run analysis** creates a durable run in PostGIS through `POST /api/enterprises/:id/analysis/jobs`. The worker looks up the run by ID, checks enterprise access again, and uses the same intersection or proximity query as the synchronous endpoint. The browser polls `GET /api/enterprises/:id/analysis/jobs/:jobId` until it can display the result. Only the account that submitted the run can check its status while it still belongs to the enterprise.

The worker handles one spatial run at a time and retries transient failures. It checks for unfinished runs when Redis connects or the worker handles a job, and keeps checking while unfinished work remains. Once the queue is clear, it stops querying PostGIS until the next job or Redis reconnect. If you refresh during a run, choose **Check pending analysis** to reopen it from the same browser tab. With `REDIS_URL` unset, the submit action runs synchronously for local development.

Matching Features lists each matched source and its matching references by name. The API returns reference IDs alongside the source IDs. The panel shows up to 20 references per source and indicates when more matched. The source count and map highlight still include every matching source. Unnamed features are labeled by their position in the dataset.

**Download report (CSV)** exports a row for every matching source and reference pair, including matches beyond the map panel's preview. It includes the dataset and feature names, site code, reference ID, and operation. Proximity reports include the threshold and minimum geometry-to-geometry distance in metres, rounded to two decimal places. For source datasets without site codes, the report uses a row code such as `ROW-0001`. Reports are limited to 100,000 pairs.

To analyze shared sites, select them in [Coordinate Builder](coordinate-builder.md) and choose **Analyze selected sites**. GeoIntel keeps an immutable snapshot as the source dataset. Choose a reusable flood, airport, or restricted-area layer from the [Reference layer library](datasets.md#reference-layer-library), or select another uploaded dataset.

## Sessions

A run is temporary. Start a new session, open a saved session, or navigate away through the dashboard to get the Save and continue, Discard, and Keep working choices. The browser handles its own confirmation when supported for a full refresh or tab close.

Save and continue sends the session name and analysis inputs to `POST /api/enterprises/:id/analysis/sessions`. The API verifies membership, runs the check again against the saved choice of datasets, and stores the returned result. Sessions are shared with enterprise members. The page loads the names from `GET /api/enterprises/:id/analysis/sessions` and opens a saved result by its ID. Opening restores the analysis layers and map highlights. Discard leaves no saved session.
