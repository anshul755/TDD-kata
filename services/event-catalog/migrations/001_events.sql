-- Up Migration
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_code text NOT NULL,
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  venue text NOT NULL,
  category text NOT NULL,
  starts_at timestamptz NOT NULL,
  unit_price_minor bigint NOT NULL CHECK (unit_price_minor >= 0),
  currency text NOT NULL DEFAULT 'INR' CHECK (currency = 'INR'),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'deleted')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX events_event_code_unique_idx ON events (upper(btrim(event_code)));
CREATE INDEX events_starts_at_idx ON events (starts_at);
CREATE INDEX events_category_idx ON events (category);
