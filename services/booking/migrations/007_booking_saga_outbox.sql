-- Up Migration
ALTER TABLE bookings
  ADD COLUMN reservation_id uuid,
  ADD COLUMN event_name text NOT NULL DEFAULT '',
  ADD COLUMN event_code text NOT NULL DEFAULT '',
  ADD COLUMN starts_at timestamptz;

CREATE UNIQUE INDEX bookings_reservation_id_unique ON bookings (reservation_id)
  WHERE reservation_id IS NOT NULL;

CREATE TABLE booking_sagas (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL,
  event_id uuid NOT NULL,
  idempotency_key_id uuid NULL REFERENCES idempotency_keys(id),
  reservation_id uuid NOT NULL UNIQUE,
  request_fingerprint text NOT NULL,
  tickets int NOT NULL CHECK (tickets >= 1),
  event_name text NULL,
  event_code text NULL,
  starts_at timestamptz NULL,
  unit_price_minor bigint NULL CHECK (unit_price_minor >= 0),
  total_price_minor bigint NULL CHECK (total_price_minor >= 0),
  currency text NOT NULL DEFAULT 'INR',
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'rejected')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX booking_sagas_idempotency_key_unique ON booking_sagas (idempotency_key_id)
  WHERE idempotency_key_id IS NOT NULL;
CREATE INDEX booking_sagas_status_created_at_idx ON booking_sagas (status, created_at);

CREATE TABLE outbox_events (
  id uuid PRIMARY KEY,
  aggregate_type text NOT NULL,
  aggregate_id text NOT NULL,
  event_type text NOT NULL,
  version int NOT NULL DEFAULT 1,
  payload jsonb NOT NULL,
  correlation_id text NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  published_at timestamptz NULL
);

CREATE INDEX booking_outbox_unpublished_created_at_idx ON outbox_events (created_at)
  WHERE published_at IS NULL;
