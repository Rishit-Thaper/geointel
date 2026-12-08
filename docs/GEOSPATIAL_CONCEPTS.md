# Geospatial concepts for GeoIntel

Status: LEARNING/DESIGN, not implementation documentation. All examples are illustrative and unexecuted. Geographic coordinates in examples are synthetic. Implementation pointers refer to planned components in ARCHITECTURE.md.

## Coordinate systems and representations

| Concept | Plain meaning and why GeoIntel needs it | Proposed implementation / example | Common mistake |
| --- | --- | --- | --- |
| GIS | Systems connecting facts to locations so relationships can be queried | Feature geometry + JSON properties + PostGIS + map; “which assets intersect this flood polygon?” | Treating a map picture as the database |
| Latitude/longitude | Angular north/south and east/west position | Point (77.6,12.9); latitude in [−90,90], longitude [−180,180] | Treating degrees as metres |
| Coordinate order | Position array order matters | GeoJSON `[longitude,latitude]`; CSV x/y columns selected explicitly | Silently swapping a plausible pair; both may fall in legal ranges |
| CRS | Definition of the coordinate frame, units and datum | CSV source_crs required; transformer records source→4326 | Guessing CRS from numeric magnitudes |
| EPSG:4326 | WGS84 geographic CRS used for normalized storage | `geometry(Geometry,4326)`; GeoJSON uses WGS84 lon/lat convention | Confusing axis conventions with array order; use always_xy in PyProj |
| Projected CRS | Flat coordinates with defined metric units and distortion | Use suitable local projected CRS for reviewed local area/buffer operations | Using arbitrary UTM zone or Web Mercator for precise global distances |
| Geometry vs geography | Planar topology vs earth-aware measurements | Geometry for viewport/intersection; `geometry::geography` for metres | Casting a huge unsupported shape and assuming all global edge cases are solved |
| Point | One coordinate pair | Installation `POINT(77.6 12.9)` | Using a point when the footprint's area is relevant |
| MultiPoint | Several points forming one feature | Multi-site record; store as one MultiPoint, not automatic split | Equating feature count with point count |
| LineString | Ordered path through coordinates | Road segment `LINESTRING(0 0,1 1)` | Reordering vertices, changing the road |
| MultiLineString | Several line components in one feature | Road record with separate segments | Dropping all but first component |
| Polygon | Closed outer ring with optional holes | Flood polygon; holes represent exclusions | Unclosed rings, self-crossing bowties, treating holes as filled |
| MultiPolygon | Several polygon parts in one feature | Region containing islands | Flattening components into a single invalid ring |
| GeoJSON | JSON geometry/features/properties using WGS84 lon/lat | RFC 7946 FeatureCollection upload/export | Accepting a legacy crs member and silently assuming normalization |
| WKT | Text encoding of geometry | Nonpoint CSV column `geometry_wkt`; export metadata says EPSG:4326 | Assuming WKT itself necessarily records CRS |

[GeoJSON RFC 7946](https://www.rfc-editor.org/rfc/rfc7946) is the proposed interchange policy. Conforming GeoJSON without crs uses that format's defined coordinates; this is not a guess about unknown CSV CRS. Reject legacy/contradictory crs members unless a future explicit conversion mode is designed. In the initial version reject Z/M and unsupported GeometryCollection instead of silently dropping information.

## Queries, indexes and rendering

| Concept | Plain meaning and why it matters | Proposed implementation / example | Common mistake |
| --- | --- | --- | --- |
| Spatial index | Data structure pruning irrelevant locations before exact tests | GiST geometry index for viewport queries | Assuming every spatial function automatically uses every index |
| GiST | PostgreSQL index framework supporting spatial search keys | `CREATE INDEX ... USING gist (geometry)` | Not checking actual query plan/selectivity |
| Bounding box | Axis-aligned extent for quick coarse filtering | `geometry && ST_MakeEnvelope(w,s,e,n,4326)` | Treating bbox overlap as exact polygon intersection |
| Intersection | Any shared point, including touching boundaries | `ST_Intersects(asset.geometry,risk.geometry)` | Assuming boundary touch never counts |
| Containment | Spatial inclusion; boundary semantics differ by predicate | COVERS includes boundary point; CONTAINS does not | Treating the functions as interchangeable |
| Proximity | Minimum distance within a threshold | `ST_DWithin(a.geometry::geography,b.geometry::geography,5000)` | Buffering or comparing raw longitude by 5000 |
| Buffer | Polygon approximation around an object | `ST_Buffer(geometry::geography,5000)::geometry` for validated local extent | Treating approximated buffer as exact or globally distortion-free |
| Spatial join | Pair records by a spatial relation instead of matching ordinary keys | Assets joined to intersecting flood polygons | Counting one asset repeatedly when several polygons overlap |
| Geometry validity | Shape respects geometry rules | Shapely validity first; ST_IsValid backstop | Silent make_valid changing topology/provenance |
| Simplification | Fewer vertices to draw faster | Optional view-only simplification at coarse zoom | Saving simplified display shape as original analysis geometry |
| Vector tiles | Small geometry chunks by map tile/zoom | Future measured optimization after viewport GeoJSON | Introducing tile infrastructure without a bottleneck |
| Map projection | Transformation from geographic coordinates to the rendered map | MapLibre typically renders Web Mercator; preserve source geometry | Confusing visual area with accurate geographic area |

[Covers documentation](https://postgis.net/docs/ST_Covers.html) defines boundary-inclusive behavior. [DWithin documentation](https://postgis.net/docs/ST_DWithin.html) distinguishes geography metres from geometry CRS units. [Buffer documentation](https://postgis.net/docs/ST_Buffer.html) explains geometry/geography behavior and approximations. Initial analysis scope rejects unsupported global extents; a projected/local validation policy must accompany buffer inputs.

## Worked SQL and Python examples
These fragments assume aliases/parameters supplied by a future scoped service; they are not a runnable migration or access-controlled API.

```sql
-- Tag already-known coordinates with their CRS.
SELECT ST_SetSRID(ST_MakePoint(77.6, 12.9), 4326);
-- Transform coordinates: tagging a new SRID alone does NOT transform them.
SELECT ST_Transform(ST_SetSRID(ST_MakePoint(77.6,12.9),4326),32643);
-- A point on the right boundary: covers=true, contains=false.
SELECT ST_Covers(p,g), ST_Contains(p,g)
FROM (SELECT ST_GeomFromText('POLYGON((0 0,1 0,1 1,0 1,0 0))',4326) p,
             ST_SetSRID(ST_MakePoint(1,0.5),4326) g) sample;
-- Metre distances and square-metre areas for supported geometry:
-- ST_Distance(a.geometry::geography,b.geometry::geography)
-- ST_Area(polygon.geometry::geography)
```

```python
from pyproj import Transformer
from shapely.geometry import Point

# Example only: an explicit source CRS, with x/y (lon/lat) ordering enforced.
transformer = Transformer.from_crs("EPSG:4326", "EPSG:32643", always_xy=True)
x, y = transformer.transform(77.6, 12.9, errcheck=True)
point = Point(x, y)  # projected coordinates; not normalized storage yet
```

GeoPandas gives a table with a geometry column and CRS, Shapely gives shape operations, and PyProj transforms coordinate frames. Assigning a CRS describes existing numbers; transforming changes them. Keep source CRS/transform version with dataset metadata. For precise runtime behavior, validate installed library versions and run the real fixtures planned in TESTING_STRATEGY.md.

## Scenario and export implications
Geographic selection must use effective proposed geometry at the requested revision. An asset dragged across the viewport boundary changes membership even though its original row stays unchanged. Full export removes bbox restriction unless the user explicitly requested filtering. Point CSV longitude/latitude derive from effective geometry; nonpoint CSV uses WKT. GeoJSON exports use geometry/properties objects, not strings containing double-encoded JSON.

## Interview prompts
Why not store latitude/longitude only? Points are only one geometry type; PostGIS indexes/relations support lines/polygons and correct units. Why GiST plus ST_Intersects? Index pruning is coarse; the predicate verifies topology. Why an expression index on geography? The query casts to geography and needs an index matching that expression. Why not ST_SetSRID to convert? It labels numbers, whereas ST_Transform changes them. Why use EXISTS for exposure counts? An asset can intersect multiple risk features yet should count once. Why revisions? A saved scientific comparison needs stable inputs, not a mutable current map.
