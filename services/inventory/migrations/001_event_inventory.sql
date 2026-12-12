-- Up Migration
CREATE TABLE event_inventory (
  event_id uuid PRIMARY KEY,
  capacity integer NOT NULL CHECK (capacity >= 0),
  available_seats integer NOT NULL,
  CONSTRAINT event_inventory_available_seats_check
    CHECK (available_seats >= 0 AND available_seats <= capacity)
);
