CREATE TABLE scenarios (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  base_dataset_id uuid NOT NULL REFERENCES datasets ON DELETE CASCADE,
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 100),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX scenarios_by_dataset ON scenarios (base_dataset_id);

CREATE TABLE scenario_moves (
  scenario_id uuid NOT NULL REFERENCES scenarios ON DELETE CASCADE,
  feature_id uuid NOT NULL REFERENCES features ON DELETE CASCADE,
  geom geometry(Point, 4326) NOT NULL,
  PRIMARY KEY (scenario_id, feature_id),
  CHECK (NOT ST_IsEmpty(geom) AND ST_X(geom) BETWEEN -180 AND 180 AND ST_Y(geom) BETWEEN -90 AND 90)
);
