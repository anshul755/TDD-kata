-- Up Migration
-- user_id is an Identity-owned identifier. Booking stores the UUID but does not
-- create a cross-service foreign key into the Identity database.
CREATE TABLE idempotency_keys (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  operation text NOT NULL,
  key text NOT NULL,
  request_fingerprint text NOT NULL,
  response_status int NULL,
  response_body jsonb NULL,
  created_at timestamptz DEFAULT now(),
  CONSTRAINT idempotency_keys_user_operation_key_unique UNIQUE (user_id, operation, key)
);

CREATE INDEX idempotency_keys_created_at_idx ON idempotency_keys (created_at);
