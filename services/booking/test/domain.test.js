const { describe, expect, it } = require('@jest/globals');
const { TicketQuantity, calculateTotal } = require('../src/modules/bookings/domain/ticket-quantity');
const { BOOKING_STATUS, assertBookable, assertCancellable } = require('../src/modules/bookings/domain/booking-rules');
const { fingerprintRequest } = require('../src/modules/bookings/domain/fingerprint-request');
const { IdempotencyKey } = require('../src/modules/bookings/domain/idempotency-key');
const { InvalidTicketQuantityError } = require('../src/modules/bookings/domain/errors');

const event = { id: 'event-1', startsAt: '2030-06-15T18:00:00.000Z', status: 'active' };
const now = new Date('2030-06-15T17:59:59.999Z');

describe('booking domain rules', () => {
  describe('TicketQuantity', () => {
    it('accepts safe integer boundaries within the configured maximum', () => {
      expect(TicketQuantity.create(1, { max: 10 }).value).toBe(1);
      expect(TicketQuantity.create(10, { max: 10 }).value).toBe(10);
    });

    it.each([0, -1, 1.5, '2', 11, Number.NaN, Number.POSITIVE_INFINITY, null, true])(
      'rejects invalid quantity %p with an API validation error',
      (value) => {
        expect(() => TicketQuantity.create(value, { max: 10 })).toThrow(InvalidTicketQuantityError);
        try {
          TicketQuantity.create(value, { max: 10 });
        } catch (error) {
          expect(error.code).toBe('VALIDATION_ERROR');
          expect(error.httpStatus).toBe(400);
          expect(error.details.code).toBe('INVALID_QUANTITY');
        }
      },
    );
  });

  describe('calculateTotal', () => {
    it('uses integer paise math', () => {
      expect(calculateTotal(150000, 2)).toBe(300000);
    });

    it('rejects multiplication that would exceed the safe integer range', () => {
      expect(() => calculateTotal(Number.MAX_SAFE_INTEGER, 2)).toThrow(RangeError);
    });
  });

  describe('assertBookable', () => {
    it('allows booking exactly the available quantity', () => {
      expect(() => assertBookable({ event, availableSeats: 4, quantity: 4, now })).not.toThrow();
    });

    it('rejects missing and deleted events', () => {
      expect(() => assertBookable({ event: null, availableSeats: 1, quantity: 1, now }))
        .toThrow(expect.objectContaining({ code: 'EVENT_NOT_FOUND', httpStatus: 404 }));
      expect(() => assertBookable({ event: { ...event, status: 'deleted' }, availableSeats: 1, quantity: 1, now }))
        .toThrow(expect.objectContaining({ code: 'EVENT_NOT_FOUND', httpStatus: 404 }));
    });

    it('rejects a booking at the exact event start', () => {
      expect(() => assertBookable({
        event,
        availableSeats: 1,
        quantity: 1,
        now: new Date(event.startsAt),
      })).toThrow(expect.objectContaining({ code: 'EVENT_STARTED', httpStatus: 409 }));
    });

    it('rejects quantities above availability', () => {
      expect(() => assertBookable({ event, availableSeats: 2, quantity: 3, now }))
        .toThrow(expect.objectContaining({ code: 'INSUFFICIENT_SEATS', httpStatus: 409 }));
    });
  });

  describe('assertCancellable', () => {
    const booking = { id: 'booking-1', userId: 'user-1', status: BOOKING_STATUS.CONFIRMED };

    it('allows the booking owner to cancel before the event starts', () => {
      expect(() => assertCancellable({ booking, userId: 'user-1', event, now })).not.toThrow();
    });

    it('rejects missing bookings', () => {
      expect(() => assertCancellable({ booking: null, userId: 'user-1', event, now }))
        .toThrow(expect.objectContaining({ code: 'BOOKING_NOT_FOUND', httpStatus: 404 }));
    });

    it('rejects cancellation by a non-owner', () => {
      expect(() => assertCancellable({ booking, userId: 'user-2', event, now }))
        .toThrow(expect.objectContaining({ code: 'NOT_BOOKING_OWNER', httpStatus: 403 }));
    });

    it('rejects already-cancelled bookings', () => {
      expect(() => assertCancellable({
        booking: { ...booking, status: BOOKING_STATUS.CANCELLED }, userId: 'user-1', event, now,
      })).toThrow(expect.objectContaining({ code: 'ALREADY_CANCELLED', httpStatus: 409 }));
    });

    it('rejects cancellation at or after the event start', () => {
      expect(() => assertCancellable({ booking, userId: 'user-1', event, now: new Date(event.startsAt) }))
        .toThrow(expect.objectContaining({ code: 'EVENT_STARTED', httpStatus: 409 }));
    });
  });

  describe('fingerprintRequest', () => {
    it('produces a stable sha256 fingerprint independent of object key order', () => {
      const first = fingerprintRequest({ method: 'POST', path: '/api/events/1/book', body: { tickets: 2, note: 'x' } });
      const second = fingerprintRequest({ method: 'POST', path: '/api/events/1/book', body: { note: 'x', tickets: 2 } });
      expect(first).toMatch(/^[a-f0-9]{64}$/);
      expect(first).toBe(second);
    });
  });

  describe('IdempotencyKey', () => {
    it('is optional and accepts the permitted length and characters', () => {
      expect(IdempotencyKey.create(undefined)).toBeNull();
      expect(IdempotencyKey.create('Abcdef_1-:.').value).toBe('Abcdef_1-:.');
      expect(IdempotencyKey.create('a'.repeat(8)).value).toHaveLength(8);
      expect(IdempotencyKey.create('a'.repeat(128)).value).toHaveLength(128);
    });

    it.each(['a'.repeat(7), 'a'.repeat(129), 'invalid key'])('rejects invalid keys', (value) => {
      expect(() => IdempotencyKey.create(value)).toThrow(
        expect.objectContaining({ code: 'VALIDATION_ERROR', httpStatus: 400 }),
      );
    });
  });
});
