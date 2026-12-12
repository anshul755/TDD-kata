#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '../..');
const FIXTURE_PATH = path.join(__dirname, 'fixtures.json');
const SUMMARY_PATH = path.join(ROOT, 'docs/testing/reports/booking-race-summary.json');

function serviceRequire(service, packageName) {
  return require(require.resolve(packageName, { paths: [path.join(ROOT, 'services', service)] }));
}

function loadDedicatedUrl(env, key) {
  const value = env[`LOAD_TEST_${key}_DATABASE_URL`];
  if (!value) throw new Error(`LOAD_TEST_${key}_DATABASE_URL is required.`);
  if (!decodeURIComponent(new URL(value).pathname.slice(1)).endsWith('_load')) {
    throw new Error(`LOAD_TEST_${key}_DATABASE_URL must point to a database ending in _load.`);
  }
  return value;
}

async function assertRace({ env = process.env } = {}) {
  if (!fs.existsSync(FIXTURE_PATH))
    throw new Error('Run tests/performance/setup.js before asserting the race.');
  if (!fs.existsSync(SUMMARY_PATH))
    throw new Error('Missing booking-race-summary.json; run k6 booking-race.js first.');
  const fixtures = JSON.parse(fs.readFileSync(FIXTURE_PATH, 'utf8'));
  const summary = JSON.parse(fs.readFileSync(SUMMARY_PATH, 'utf8'));
  const insufficient = summary.metrics?.insufficient_seats_responses?.values?.count;
  if (insufficient !== 90) {
    throw new Error(
      `Expected k6 to record 90 INSUFFICIENT_SEATS responses; found ${String(insufficient)}.`,
    );
  }

  const { Pool } = serviceRequire('booking', 'pg');
  const bookingPool = new Pool({ connectionString: loadDedicatedUrl(env, 'BOOKING'), max: 2 });
  const inventoryPool = new Pool({ connectionString: loadDedicatedUrl(env, 'INVENTORY'), max: 2 });
  let bookingStats;
  let inventoryStats;
  try {
    const bookingResult = await bookingPool.query(
      `SELECT count(*) FILTER (WHERE status = 'confirmed')::int AS confirmed_count,
              COALESCE(sum(tickets) FILTER (WHERE status = 'confirmed'), 0)::int AS confirmed_tickets
         FROM bookings WHERE event_id = $1`,
      [fixtures.raceEventId],
    );
    const inventoryResult = await inventoryPool.query(
      'SELECT capacity, available_seats FROM event_inventory WHERE event_id = $1',
      [fixtures.raceEventId],
    );
    bookingStats = bookingResult.rows[0];
    inventoryStats = inventoryResult.rows[0];
  } finally {
    await Promise.all([bookingPool.end(), inventoryPool.end()]);
  }
  if (!inventoryStats) throw new Error('Race event is missing from Inventory database.');
  const failures = [];
  if (bookingStats.confirmed_count !== 10)
    failures.push(`confirmed bookings=${bookingStats.confirmed_count} (expected 10)`);
  if (bookingStats.confirmed_tickets !== 10)
    failures.push(`confirmed tickets=${bookingStats.confirmed_tickets} (expected 10)`);
  if (inventoryStats.available_seats !== 0)
    failures.push(`available seats=${inventoryStats.available_seats} (expected 0)`);
  if (inventoryStats.capacity !== 10)
    failures.push(`capacity=${inventoryStats.capacity} (expected 10)`);
  if (failures.length) throw new Error(failures.join('; '));

  const integrity = spawnSync(
    process.execPath,
    [path.join(ROOT, 'server/scripts/check-integrity.js')],
    {
      cwd: ROOT,
      encoding: 'utf8',
      env: {
        ...env,
        IDENTITY_DATABASE_URL: loadDedicatedUrl(env, 'IDENTITY'),
        CATALOG_DATABASE_URL: loadDedicatedUrl(env, 'CATALOG'),
        INVENTORY_DATABASE_URL: loadDedicatedUrl(env, 'INVENTORY'),
        BOOKING_DATABASE_URL: loadDedicatedUrl(env, 'BOOKING'),
      },
    },
  );
  if (integrity.status !== 0) {
    throw new Error(
      `Integrity check failed (exit ${String(integrity.status)}):\n${integrity.stdout}\n${integrity.stderr}`,
    );
  }

  const result = {
    confirmedBookings: bookingStats.confirmed_count,
    confirmedTickets: bookingStats.confirmed_tickets,
    availableSeats: inventoryStats.available_seats,
    insufficientSeatsResponses: insufficient,
    integrity: 'passed',
  };
  process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  return result;
}

if (require.main === module) {
  serviceRequire('identity', 'dotenv').config({ path: path.join(ROOT, '.env') });
  assertRace().catch((error) => {
    process.stderr.write(`Race assertion failed: ${error.message}\n`);
    process.exitCode = 1;
  });
}

module.exports = { assertRace };
