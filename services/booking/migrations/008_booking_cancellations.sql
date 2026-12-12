-- Up Migration
CREATE TABLE booking_cancellations (
  id uuid PRIMARY KEY,
  booking_id uuid NOT NULL UNIQUE REFERENCES bookings(id),
  reservation_id uuid NOT NULL,
  event_id uuid NOT NULL,
  user_id uuid NOT NULL,
  tickets int NOT NULL CHECK (tickets >= 1),
  requested_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'completed')),
  completed_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX booking_cancellations_status_created_at_idx
  ON booking_cancellations (status, created_at);
