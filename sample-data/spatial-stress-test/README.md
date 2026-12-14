# Synthetic spatial analysis test pack

These polygons are fictional test data. They do not represent actual flood hazards, airports, or government restrictions.

1. Upload `candidate-sites.geojson` and `all-reference-zones.geojson` under **Datasets**.
2. Open **Spatial analysis**. Choose **candidate-sites.geojson** as Source and a zone file as Reference.
3. Run **Intersection**, then rerun with **Proximity** set to **250 m**.

| Reference | Features | Intersection matches | Proximity matches at 250 m |
| --- | ---: | ---: | ---: |
| All reference zones | 120 | 600 | 960 |
| Flood zones | 40 | 200 | 320 |
| Airport zones | 40 | 200 | 320 |
| Restricted zones | 40 | 200 | 320 |

The source has 1,440 footprints. Each zone has two footprints fully inside it, two that partly overlap, one that touches its boundary, three nearby without touching, and four farther away. Intersection includes boundary touches. Proximity includes intersecting footprints because their distance is zero. The `scenario` and `test_zone` properties let you audit the expected result for each footprint.

Upload the three individual zone files only if you want to test the categories separately. The combined reference file already includes all three.
