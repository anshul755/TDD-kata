CREATE ROLE etb_identity LOGIN PASSWORD 'etb_dev_password';
CREATE ROLE etb_catalog LOGIN PASSWORD 'etb_dev_password';
CREATE ROLE etb_inventory LOGIN PASSWORD 'etb_dev_password';
CREATE ROLE etb_booking LOGIN PASSWORD 'etb_dev_password';

CREATE DATABASE etb_identity_test OWNER etb_identity;
CREATE DATABASE etb_catalog_test OWNER etb_catalog;
CREATE DATABASE etb_inventory_test OWNER etb_inventory;
CREATE DATABASE etb_booking_test OWNER etb_booking;
