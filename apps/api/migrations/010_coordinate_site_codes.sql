ALTER TABLE coordinate_sites
  ADD COLUMN site_number bigint GENERATED ALWAYS AS IDENTITY;

ALTER TABLE coordinate_sites
  ADD COLUMN site_code text GENERATED ALWAYS AS (
    'SITE-' || lpad(site_number::text, greatest(4, length(site_number::text)), '0')
  ) STORED UNIQUE;
