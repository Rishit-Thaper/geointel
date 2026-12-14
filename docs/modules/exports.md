# Scenario exports

In Scenarios, choose Download GeoJSON or Download CSV. The API exports the complete saved proposal. This includes original features without a change and updated coordinates for moved points. Finish saving or discard a local edit before exporting.

`GET /api/enterprises/:id/scenarios/:scenarioId/export/:format` supports `geojson` and `csv`. The API checks current enterprise access. GeoJSON preserves geometry and properties. CSV is available for point datasets and includes longitude, latitude, and the union of property columns. Text resembling spreadsheet formulas is prefixed to keep it as text.
