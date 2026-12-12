const express = require('express');
const request = require('supertest');
const { describe, expect, it } = require('@jest/globals');
const { createBookingRouter } = require('../src/routes/bookings');

describe('Booking API Gateway cancellation route', () => {
  it('forwards cancellation to Booking with the caller token and passes the response through', async () => {
    const booking = { id: 'booking-id', status: 'cancelled' };
    const fetchImpl = jest.fn(async (_url, options) => ({
      status: 200,
      ok: true,
      json: async () => booking,
      options,
    }));
    const app = express();
    app.use((req, _res, next) => { req.id = 'request-123'; next(); });
    app.use('/api/bookings', createBookingRouter({ baseUrl: 'http://booking.local', fetchImpl }));
    const response = await request(app).post('/api/bookings/booking-id/cancel')
      .set('Authorization', 'Bearer user-token');

    expect(response.status).toBe(200);
    expect(response.body).toEqual(booking);
    expect(fetchImpl).toHaveBeenCalledWith('http://booking.local/api/bookings/booking-id/cancel', {
      method: 'POST',
      headers: { Accept: 'application/json', Authorization: 'Bearer user-token', 'X-Request-Id': 'request-123' },
    });
  });

  it('preserves Booking error status and response body', async () => {
    const fetchImpl = jest.fn(async () => ({
      status: 409,
      ok: false,
      json: async () => ({ code: 'ALREADY_CANCELLED', message: 'Already cancelled.', requestId: 'req-1' }),
    }));
    const app = express();
    app.use('/api/bookings', createBookingRouter({ baseUrl: 'http://booking.local', fetchImpl }));
    const response = await request(app).post('/api/bookings/booking-id/cancel');
    expect(response.status).toBe(409);
    expect(response.body.code).toBe('ALREADY_CANCELLED');
  });
});
