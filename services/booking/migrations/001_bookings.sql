-- Up Migration
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE bookings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL,
  user_id uuid NOT NULL,
  tickets int NOT NULL CHECK (tickets >= 1),
  unit_price_minor bigint NOT NULL CHECK (unit_price_minor >= 0),
  total_price_minor bigint NOT NULL CHECK (total_price_minor >= 0),
  currency text NOT NULL DEFAULT 'INR',
  status text NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed', 'cancelled')),
  booked_at timestamptz NOT NULL,
  cancelled_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT bookings_total_price_matches_tickets CHECK (total_price_minor = unit_price_minor * tickets)
);

CREATE INDEX bookings_user_booked_at_idx ON bookings (user_id, booked_at DESC);
CREATE INDEX bookings_event_id_idx ON bookings (event_id);
