-- Up Migration
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE outbox_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  aggregate_type text NOT NULL,
  aggregate_id text NOT NULL,
  event_type text NOT NULL,
  version int NOT NULL DEFAULT 1,
  payload jsonb NOT NULL,
  correlation_id text NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  published_at timestamptz NULL
);

CREATE INDEX identity_outbox_unpublished_created_at_idx
  ON outbox_events (created_at, id)
  WHERE published_at IS NULL;
