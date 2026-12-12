#!/usr/bin/env node
'use strict';

const path = require('node:path');
const { randomUUID } = require('node:crypto');

const ROOT = path.resolve(__dirname, '../..');

function serviceRequire(service, packageName) {
  return require(require.resolve(packageName, { paths: [path.join(ROOT, 'services', service)] }));
}

function requireLoadDatabaseUrls(env) {
  const names = ['IDENTITY', 'CATALOG', 'INVENTORY', 'BOOKING'];
  const urls = {};
  const databaseNames = new Set();
  for (const name of names) {
    const key = `LOAD_TEST_${name}_DATABASE_URL`;
    const value = env[key];
    if (!value) throw new Error(`${key} is required and must point to a dedicated load database.`);
    const databaseName = decodeURIComponent(new URL(value).pathname.slice(1));
    if (!databaseName.endsWith('_load')) {
      throw new Error(`${key} must target a dedicated database whose name ends in _load.`);
    }
    if (databaseNames.has(databaseName)) {
      throw new Error(`${key} must use a different dedicated database for each service.`);
    }
    databaseNames.add(databaseName);
    urls[name.toLowerCase()] = value;
  }
  if (new Set(Object.values(urls)).size !== names.length) {
    throw new Error('Each service must use a different load-test database URL.');
  }
  return urls;
}

function positiveInt(value, fallback, name) {
  const parsed = value === undefined ? fallback : Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 1)
    throw new Error(`${name} must be a positive integer.`);
  return parsed;
}

async function seedLoadState({ env = process.env, now = () => new Date() } = {}) {
  serviceRequire('identity', 'dotenv').config({ path: path.join(ROOT, '.env') });
  const urls = requireLoadDatabaseUrls(env);
  const customerCount = positiveInt(env.LOAD_TEST_CUSTOMERS, 200, 'LOAD_TEST_CUSTOMERS');
  const eventCount = positiveInt(env.LOAD_TEST_EVENTS, 50, 'LOAD_TEST_EVENTS');
  if (customerCount < 100)
    throw new Error('LOAD_TEST_CUSTOMERS must be at least 100 for booking-race.js.');
  if (eventCount < 1) throw new Error('LOAD_TEST_EVENTS must be at least 1.');

  const { Pool } = serviceRequire('identity', 'pg');
  const argon2 = serviceRequire('identity', 'argon2');
  const identityTokenPath = path.join(
    ROOT,
    'services/identity/src/modules/auth/infrastructure/jwt-token.service.js',
  );
  const { JwtTokenService } = require(identityTokenPath);
  const jwtSecret = env.JWT_SECRET;
  const jwtIssuer = env.JWT_ISSUER;
  const jwtAudience = env.JWT_AUDIENCE;
  if (typeof jwtSecret !== 'string' || jwtSecret.length < 32 || !jwtIssuer || !jwtAudience) {
    throw new Error('JWT_SECRET (32+ chars), JWT_ISSUER and JWT_AUDIENCE are required.');
  }

  const pools = Object.fromEntries(
    Object.entries(urls).map(([service, connectionString]) => [
      service,
      new Pool({ connectionString, max: 5 }),
    ]),
  );
  const customerPasswordHash = await argon2.hash(`${randomUUID()}-LoadOnly9`, {
    type: argon2.argon2id,
  });
  const adminPasswordHash = await argon2.hash(`${randomUUID()}-LoadAdmin9`, {
    type: argon2.argon2id,
  });
  const runId = randomUUID().replaceAll('-', '').slice(0, 10).toUpperCase();
  const customers = Array.from({ length: customerCount }, (_, index) => ({
    id: randomUUID(),
    name: `Load Customer ${index + 1}`,
    email: `load-${runId}-${index + 1}@example.invalid`,
    role: 'customer',
    mustChangePassword: false,
  }));
  const admin = {
    id: randomUUID(),
    name: 'Load Test Administrator',
    email: `load-admin-${runId}@example.invalid`,
    role: 'admin',
    mustChangePassword: false,
  };
  const tokenService = new JwtTokenService({
    secret: jwtSecret,
    issuer: jwtIssuer,
    audience: jwtAudience,
    expiresIn: env.JWT_EXPIRES_IN || '30m',
    clock: { now },
  });
  const events = Array.from({ length: eventCount }, (_, index) => {
    const id = randomUUID();
    const isRaceEvent = index === 0;
    return {
      id,
      eventCode: `LOAD-${runId}-${String(index + 1).padStart(3, '0')}`,
      name: isRaceEvent ? `Load Race ${runId}` : `Load Event ${index + 1} ${runId}`,
      description: 'Generated performance fixture',
      venue: `Load Venue ${(index % 10) + 1}`,
      category: `Load Category ${(index % 5) + 1}`,
      startsAt: new Date(now().getTime() + 30 * 24 * 60 * 60 * 1000 + index * 60_000).toISOString(),
      unitPriceMinor: 10000 + index * 125,
      currency: 'INR',
      status: 'active',
      capacity: isRaceEvent ? 10 : 1000,
      availableSeats: isRaceEvent ? 10 : 1000,
    };
  });

  try {
    // Each cleanup and seed query is confined to the owning service's dedicated database.
    await pools.identity.query('TRUNCATE TABLE outbox_events, users RESTART IDENTITY CASCADE');
    await pools.catalog.query(
      'TRUNCATE TABLE processed_events, audit_log, outbox_events, events RESTART IDENTITY CASCADE',
    );
    await pools.inventory.query(
      'TRUNCATE TABLE processed_events, audit_log, outbox_events, inventory_reservations, event_inventory, event_catalog_projection RESTART IDENTITY CASCADE',
    );
    await pools.booking.query(
      'TRUNCATE TABLE processed_events, audit_log, outbox_events, booking_cancellations, booking_sagas, bookings, idempotency_keys RESTART IDENTITY CASCADE',
    );

    await pools.identity.query(
      `INSERT INTO users (id, name, email, password_hash, role, must_change_password)
       VALUES ($1, $2, $3, $4, 'admin', false)`,
      [admin.id, admin.name, admin.email, adminPasswordHash],
    );
    const customerValues = [];
    const customerPlaceholders = customers.map((customer, index) => {
      const offset = index * 4;
      customerValues.push(customer.id, customer.name, customer.email, customerPasswordHash);
      return `($${offset + 1}, $${offset + 2}, $${offset + 3}, $${offset + 4}, 'customer', false)`;
    });
    await pools.identity.query(
      `INSERT INTO users (id, name, email, password_hash, role, must_change_password) VALUES ${customerPlaceholders.join(', ')}`,
      customerValues,
    );

    const eventValues = [];
    const eventPlaceholders = events.map((event, index) => {
      const offset = index * 8;
      eventValues.push(
        event.id,
        event.eventCode,
        event.name,
        event.description,
        event.venue,
        event.category,
        event.startsAt,
        event.unitPriceMinor,
      );
      return `($${offset + 1}, $${offset + 2}, $${offset + 3}, $${offset + 4}, $${offset + 5}, $${offset + 6}, $${offset + 7}, $${offset + 8})`;
    });
    await pools.catalog.query(
      `INSERT INTO events (id, event_code, name, description, venue, category, starts_at, unit_price_minor)
       VALUES ${eventPlaceholders.join(', ')}`,
      eventValues,
    );

    const inventoryValues = [];
    const projectionValues = [];
    const inventoryRows = events.map((event, index) => {
      const offset = index * 3;
      inventoryValues.push(event.id, event.capacity, event.availableSeats);
      const placeholder = `($${offset + 1}, $${offset + 2}, $${offset + 3})`;
      const pOffset = index * 10;
      projectionValues.push(
        event.id,
        event.eventCode,
        event.name,
        event.description,
        event.venue,
        event.category,
        event.startsAt,
        event.unitPriceMinor,
        event.currency,
        event.status,
      );
      return {
        inventory: placeholder,
        projection: `($${pOffset + 1}, $${pOffset + 2}, $${pOffset + 3}, $${pOffset + 4}, $${pOffset + 5}, $${pOffset + 6}, $${pOffset + 7}, $${pOffset + 8}, $${pOffset + 9}, $${pOffset + 10})`,
      };
    });
    await pools.inventory.query(
      `INSERT INTO event_inventory (event_id, capacity, available_seats) VALUES ${inventoryRows.map((row) => row.inventory).join(', ')}`,
      inventoryValues,
    );
    await pools.inventory.query(
      `INSERT INTO event_catalog_projection
        (event_id, event_code, name, description, venue, category, starts_at, unit_price_minor, currency, status)
       VALUES ${inventoryRows.map((row) => row.projection).join(', ')}`,
      projectionValues,
    );

    const customerFixtures = customers.map((customer) => ({
      id: customer.id,
      token: tokenService.sign(customer),
    }));
    const fixtures = {
      generatedAt: now().toISOString(),
      apiBaseUrl: env.LOAD_TEST_API_URL || 'http://localhost:4000',
      admin: { id: admin.id, token: tokenService.sign(admin) },
      customers: customerFixtures,
      events,
      raceEventId: events[0].id,
      raceEvent: events[0],
    };
    const fixturePath = path.join(__dirname, 'fixtures.json');
    require('node:fs').writeFileSync(fixturePath, `${JSON.stringify(fixtures, null, 2)}\n`, {
      mode: 0o600,
    });
    process.stdout.write(
      `Seeded ${customerCount} customers and ${eventCount} events across four isolated load databases. Fixtures: ${fixturePath}\n`,
    );
    return fixtures;
  } finally {
    await Promise.all(Object.values(pools).map((pool) => pool.end()));
  }
}

if (require.main === module) {
  seedLoadState().catch((error) => {
    process.stderr.write(`Performance setup failed: ${error.message}\n`);
    process.exitCode = 1;
  });
}

module.exports = { requireLoadDatabaseUrls, seedLoadState };
