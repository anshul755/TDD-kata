-- Up Migration
CREATE TABLE event_catalog_projection (
  event_id uuid PRIMARY KEY,
  event_code text NOT NULL,
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  venue text NOT NULL,
  category text NOT NULL,
  starts_at timestamptz NOT NULL,
  unit_price_minor bigint NOT NULL CHECK (unit_price_minor >= 0),
  currency text NOT NULL DEFAULT 'INR' CHECK (currency = 'INR'),
  status text NOT NULL CHECK (status IN ('active', 'deleted')),
  updated_at timestamptz NOT NULL DEFAULT now()
);
