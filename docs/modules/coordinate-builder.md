# Coordinate Builder

Open **Coordinate Builder**, choose an industry once, then select **Draw on map**. New locations reuse the selected industry, including after a refresh. You can change the selection between drawings. Saved locations retain their original industry. For each location, choose **Asset** (one point), **Linear**, or **Area**, and enter a name or use the suggested site number.

Click the map to place vertices in order. Click the starting corner to close an area, or double-click to finish a line or asset. For typed input, open **Manual coordinates** below the map and use **Finish drawing** when ready. Review the geometry and choose **Save location** under the map. The site appears as a numbered pin and a card in **Saved locations**. Choose **Add location** to start another site.

Select a location card or numbered pin to zoom in and edit it. Drag a vertex to move it. Click or drag a smaller edge handle to insert a vertex. To reposition a line or area, choose **Move entire shape** and drag the blue marker. Choose **Save changes** to update the site. You can export the open location as CSV or KML.

Use **Basemap → Satellite** to see Esri World Imagery while drawing. Switching basemaps keeps the same drawing and map position. To enable Satellite, add an [ArcGIS Location Platform browser API key](https://developers.arcgis.com/documentation/security-and-authentication/api-key-authentication/) with basemap access to `NEXT_PUBLIC_ARCGIS_API_KEY` in the root `.env`, then restart `pnpm dev:web`. Restrict the browser key to your app's referrers.

| Export | Contents |
| --- | --- |
| KML | One placemark per site, with its Point, LineString, or Polygon, location name, and industry. Polygon export closes the boundary. |
| CSV | One row per vertex, in the order `site name,site code,lat,long,description`. Rows for the same geometry share a code such as `SITE-0001`. Save new sites before exporting CSV so GeoIntel can assign the code. |

Set **Site name** and an optional **Description** when adding or editing a location. Use **Download all sites** in **Saved locations** to export the full saved list as one CSV or KML file. Save any open changes first to include them.

Use KML when the receiving platform needs to preserve a line or area. GLOBHE documents KML for area uploads, and its [CSV import documentation](https://platform.globhe.com/developers) points to a template for site CSVs. Check that template before using the generic GeoIntel CSV there. See the [GLOBHE upload guide](https://www.globhe.com/resources-collection/how-do-i-order-data-from-crowddroning-by-globhe) for more about each order flow.

Saved locations are stored in PostGIS and can be opened or edited by members of the same enterprise. If you have sites from the browser-only version, use **Import browser sites** from the browser and account where you created them. Import keeps the original site IDs and leaves existing shared records intact. If another member has saved a newer version, cancel the conflicting draft and reopen the site before editing again.

Use the checkboxes in **Saved locations** and choose **Analyze selected sites**, or choose **Analyze all sites** with no boxes selected. GeoIntel creates a reusable dataset snapshot, opens **Spatial Analysis**, and preselects that snapshot as the source. Choose a reference dataset and run a check. Later site edits leave existing snapshots and sessions intact.

The browser generates the downloads. The map uses [MapLibre](map.md) for rendering. Coordinates use WGS 84 longitude and latitude. The exporter validates coordinate ranges, counts, and area boundaries and writes standard [KML geometries](https://developers.google.com/kml/documentation/kmlreference).

Valid polygons show their estimated coverage while drawing and on their saved cards. The estimate uses a spherical Earth model and displays in square metres, hectares, or square kilometres.
