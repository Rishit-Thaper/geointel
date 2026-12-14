# Map

The enterprise page mounts `apps/web/app/datasets/dataset-workspace.tsx`. It lists dataset metadata and fetches GeoJSON when a layer is shown. `dataset-map.tsx` uses MapLibre to draw areas and points, fit the visible dataset when it is opened, and inspect features on click.

Layer visibility and the selected feature live in the page. The server enforces access on every data request. The browser fetches public tiles for the OpenStreetMap basemap. Imported features are rendered locally from GeoIntel API responses. Switch off the basemap to view overlays without tiles.

Upload the sample point and area files together. Check that a point within a polygon can still be clicked, that the property panel shows the selected feature, and that toggling a layer removes it from the map. Switching enterprises resets the map and fetches only the newly selected enterprise's datasets.

The renderer uses Web Mercator. Polar coordinates are stored in PostGIS, and locations beyond the Mercator latitude range may fall outside the basemap.

The [analysis controls](analysis.md) highlight matches in yellow on the source layer and zoom to the matching features. The reference layer is also shown for context.

Hover over a point or area for its name, dataset, and a few properties. Click it for the full property list. The same feature names appear in analysis results.

For proximity results, dashed lines connect matching point pairs and the map fits both endpoints. Lines appear when both dataset layers are visible. They represent direct connections between markers. Clearing results also clears the lines.

Click a source or reference name in Matching Features to zoom to that feature. If its layer is hidden, GeoIntel turns it back on.
