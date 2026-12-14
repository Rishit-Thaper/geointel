CREATE TABLE coordinate_sites (
  enterprise_id uuid NOT NULL REFERENCES enterprises ON DELETE CASCADE,
  id uuid NOT NULL,
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 100),
  description text NOT NULL DEFAULT '',
  industry text NOT NULL,
  geom geometry(Geometry, 4326) NOT NULL,
  revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (enterprise_id, id),
  CHECK (GeometryType(geom) IN ('POINT', 'LINESTRING', 'POLYGON')
    AND NOT ST_IsEmpty(geom) AND ST_IsValid(geom))
);

ALTER TABLE features DROP CONSTRAINT features_valid_geometry;
ALTER TABLE features ADD CONSTRAINT features_valid_geometry CHECK (
  GeometryType(geom) IN ('POINT', 'LINESTRING', 'POLYGON', 'MULTIPOLYGON')
  AND NOT ST_IsEmpty(geom)
  AND ST_IsValid(geom)
);
