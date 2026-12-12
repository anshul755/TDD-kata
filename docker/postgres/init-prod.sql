CREATE ROLE etb_identity LOGIN PASSWORD 'etb_dev_password';
CREATE ROLE etb_catalog LOGIN PASSWORD 'etb_dev_password';
CREATE ROLE etb_inventory LOGIN PASSWORD 'etb_dev_password';
CREATE ROLE etb_booking LOGIN PASSWORD 'etb_dev_password';

CREATE DATABASE etb_identity OWNER etb_identity;
CREATE DATABASE etb_catalog OWNER etb_catalog;
CREATE DATABASE etb_inventory OWNER etb_inventory;
CREATE DATABASE etb_booking OWNER etb_booking;
