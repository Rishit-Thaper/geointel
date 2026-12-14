# Datasets

Open an enterprise and upload a file from the map panel. The browser sends one multipart field named `file`. NestJS validates the request, checks current enterprise membership, parses the file, and inserts its dataset and features in one transaction.

| Method | API route |
|---|---|
| GET | `/api/enterprises/:id/datasets` |
| POST | `/api/enterprises/:id/datasets` |
| GET | `/api/enterprises/:id/datasets/:datasetId/features` |

- CSV requires unique headers including `longitude` and `latitude`. Extra columns are kept as text properties. The parser supports quoted values.
- GeoJSON accepts a WGS 84 FeatureCollection containing two-dimensional Point, Polygon, and MultiPolygon features. Coordinates must be longitude then latitude. GeoJSON property objects are preserved.
- Uploads are limited to 1 MiB and 5,000 features. Invalid records reject the upload. PostGIS rejects invalid polygon topology, and errors roll back both tables.
- All enterprise roles can upload and read datasets in their enterprise. Requests for other enterprises or dataset IDs outside the selected enterprise return 404.

See `apps/api/src/datasets/parse-dataset.ts` for format validation and `datasets.service.ts` for the spatial insert and read queries. `datasets` stores metadata and `features` stores geometries and properties. The original file is held in memory during import.

## Reference layer library

In **Datasets**, open **Upload reference layer**. Choose Flood zones, Airport zones, or Restricted areas, attach a file, and enter its publisher name or source URL and the date the publisher last updated the data. Use GeoJSON for boundaries and CSV for reference points.

The uploaded layer is shared with the enterprise and appears in the Reference layer library. In **Spatial analysis**, choose it from the library group in the **Reference dataset** selector. The data source and last-updated date appear with the selected layer and in the results.

For an existing dataset, choose **Mark as reference layer** from its entry under **Layers**, then fill in the same metadata. The library uses the original dataset and existing analysis sessions keep their links to it. Use **Edit reference details** to correct the metadata later.

To verify, upload the files in `sample-data/`. Check that they appear on the map. Try a CSV latitude of 91 and confirm the API rejects it and the list stays unchanged.
