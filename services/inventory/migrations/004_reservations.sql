-- Up Migration
CREATE TABLE inventory_reservations (
  reservation_id uuid PRIMARY KEY,
  event_id uuid NOT NULL,
  tickets int NOT NULL CHECK (tickets >= 1),
  status text NOT NULL CHECK (status IN ('reserved', 'released')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX inventory_reservations_event_status_idx
  ON inventory_reservations (event_id, status);
