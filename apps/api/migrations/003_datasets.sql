CREATE TABLE datasets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  enterprise_id uuid NOT NULL REFERENCES enterprises ON DELETE CASCADE,
  name text NOT NULL,
  format text NOT NULL CHECK (format IN ('csv', 'geojson')),
  feature_count integer NOT NULL CHECK (feature_count BETWEEN 1 AND 5000),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX datasets_by_enterprise ON datasets (enterprise_id, created_at DESC, id);

CREATE TABLE features (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dataset_id uuid NOT NULL REFERENCES datasets ON DELETE CASCADE,
  ordinal integer NOT NULL CHECK (ordinal > 0),
  geom geometry(Geometry, 4326) NOT NULL,
  properties jsonb NOT NULL CHECK (jsonb_typeof(properties) = 'object'),
  UNIQUE (dataset_id, ordinal),
  CONSTRAINT features_valid_geometry CHECK (
    GeometryType(geom) IN ('POINT', 'POLYGON', 'MULTIPOLYGON')
    AND NOT ST_IsEmpty(geom)
    AND ST_IsValid(geom)
  )
);

CREATE INDEX features_geom_idx ON features USING gist (geom);
