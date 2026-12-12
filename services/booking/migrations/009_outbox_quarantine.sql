-- Up Migration
ALTER TABLE outbox_events
  ADD COLUMN failed_at timestamptz NULL,
  ADD COLUMN failed_reason text NULL;

CREATE INDEX booking_outbox_ready_created_at_idx
  ON outbox_events (created_at, id)
  WHERE published_at IS NULL AND failed_at IS NULL;
