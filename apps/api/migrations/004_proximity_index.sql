CREATE INDEX features_geography_idx ON features USING gist ((geom::geography));
