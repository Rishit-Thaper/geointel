CREATE TABLE analysis_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  enterprise_id uuid NOT NULL REFERENCES enterprises ON DELETE CASCADE,
  account_id uuid NOT NULL REFERENCES accounts ON DELETE CASCADE,
  source_dataset_id uuid NOT NULL REFERENCES datasets ON DELETE CASCADE,
  target_dataset_id uuid NOT NULL REFERENCES datasets ON DELETE CASCADE,
  spatial_check jsonb NOT NULL,
  status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'running', 'completed', 'failed')),
  attempt_count integer NOT NULL DEFAULT 0 CHECK (attempt_count BETWEEN 0 AND 3),
  result jsonb,
  error text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX analysis_jobs_pending ON analysis_jobs (updated_at)
  WHERE status IN ('queued', 'running');
