ALTER TABLE datasets
  ADD COLUMN reference_category text,
  ADD COLUMN data_source text,
  ADD COLUMN data_updated_on date,
  ADD CONSTRAINT datasets_reference_metadata CHECK (
    num_nonnulls(reference_category, data_source, data_updated_on) = 0
    OR (
      num_nonnulls(reference_category, data_source, data_updated_on) = 3
      AND reference_category IN ('flood', 'airport', 'restricted')
      AND length(btrim(data_source)) BETWEEN 1 AND 500
    )
  );
