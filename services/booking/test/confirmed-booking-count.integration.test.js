const request = require('supertest');
const { afterAll, beforeEach, describe, expect, it } = require('@jest/globals');
const { createApp } = require('../src/app');
const { PostgresBookingRepository } = require('../src/modules/bookings/infrastructure/postgres-booking.repository');
const { closePool, getPool, resetDb } = require('./helpers/db');

const pool = getPool();
const app = createApp({ serviceToken: 'booking-service-test-token', pool, bookingRepository: new PostgresBookingRepository() });
const eventId = 'a0000000-0000-4000-8000-000000000001';
const userId = 'b0000000-0000-4000-8000-000000000001';

beforeEach(resetDb);
afterAll(closePool);

describe('confirmed booking count internal API', () => {
  it('counts confirmed bookings only from the Booking database', async () => {
    await pool.query(`INSERT INTO bookings(event_id,user_id,tickets,unit_price_minor,total_price_minor,status,booked_at,cancelled_at)
      VALUES ($1,$2,2,500,1000,'confirmed',now(),NULL), ($1,$2,1,500,500,'cancelled',now(),now())`, [eventId, userId]);
    const response = await request(app).get(`/internal/v1/events/${eventId}/confirmed-booking-count`)
      .set('X-Service-Token', 'booking-service-test-token');
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ count: 1 });
  });

  it('requires the internal service token', async () => {
    const response = await request(app).get(`/internal/v1/events/${eventId}/confirmed-booking-count`);
    expect(response.status).toBe(401);
  });
});
