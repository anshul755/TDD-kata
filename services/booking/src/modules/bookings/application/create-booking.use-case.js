const { randomUUID } = require('node:crypto');
const { TicketQuantity, calculateTotal } = require('../domain/ticket-quantity');
const { assertBookable } = require('../domain/booking-rules');
const { IdempotencyKey } = require('../domain/idempotency-key');
const { fingerprintRequest } = require('../domain/fingerprint-request');
const { IdempotencyConflictError } = require('../domain/errors');

const OPERATION = 'create-booking';

class CreateBookingUseCase {
  constructor({ bookingRepository, outboxRepository, transaction, catalogClient, inventoryClient, clock, maxTicketsPerBooking = 10 }) {
    const runTransaction = typeof transaction === 'function'
      ? transaction
      : (callback) => transaction.run(callback);
    Object.assign(this, {
      bookingRepository,
      outboxRepository,
      transaction: runTransaction,
      catalogClient,
      inventoryClient,
      clock,
      maxTicketsPerBooking,
    });
  }

  async execute({ eventId, userId, tickets, idempotencyKey, method = 'POST', path, correlationId }) {
    const quantity = TicketQuantity.create(tickets, { max: this.maxTicketsPerBooking });
    const key = IdempotencyKey.create(idempotencyKey);
    const fingerprint = fingerprintRequest({ method, path: path || `/api/events/${eventId}/book`, body: { tickets } });
    const claim = await this.claim({ eventId, userId, quantity, key, fingerprint });
    if (claim.replay) return { booking: claim.body, replayed: true };

    try {
      const quote = await this.catalogClient.getBookingQuote(eventId, { correlationId });
      const quoteTime = this.clock.now();
      assertBookable({ event: quote, availableSeats: Number.MAX_SAFE_INTEGER, quantity: quantity.value, now: quoteTime });
      const totalPriceMinor = calculateTotal(Number(quote.unitPriceMinor), quantity.value);
      await this.transaction((client) => this.bookingRepository.saveQuote(client, claim.saga.id, quote, totalPriceMinor));

      await this.inventoryClient.reserve({
        eventId,
        reservationId: claim.saga.reservationId,
        tickets: quantity.value,
      }, { correlationId });

      const booking = await this.confirm({ claim, quote, userId, eventId, tickets: quantity.value, totalPriceMinor, correlationId });
      return { booking, replayed: Boolean(claim.replayedRequest) };
    } catch (error) {
      await this.compensate(claim, quantity.value);
      throw error;
    }
  }

  async claim({ eventId, userId, quantity, key, fingerprint }) {
    return this.transaction(async (client) => {
      let idempotency = null;
      if (key) {
        idempotency = await this.bookingRepository.insertIdempotency(client, {
          userId, operation: OPERATION, key: key.value, fingerprint,
        });
        if (!idempotency) {
          idempotency = await this.bookingRepository.findIdempotencyForUpdate(client, {
            userId, operation: OPERATION, key: key.value,
          });
          if (idempotency.request_fingerprint !== fingerprint) throw new IdempotencyConflictError();
          if (idempotency.response_status && idempotency.response_body) {
            return { replay: true, body: idempotency.response_body };
          }
          const existingSaga = await this.bookingRepository.findSagaByIdempotencyId(client, idempotency.id);
          if (existingSaga?.status === 'confirmed') {
            const booking = await this.bookingRepository.findByReservationId(client, existingSaga.reservationId);
            return { replay: true, body: booking };
          }
          if (existingSaga) return {
            replay: false, replayedRequest: true, idempotencyKeyId: idempotency.id, saga: existingSaga,
          };
        }
      }

      const saga = await this.bookingRepository.createSaga(client, {
        id: randomUUID(),
        userId,
        eventId,
        idempotencyKeyId: idempotency?.id || null,
        reservationId: randomUUID(),
        fingerprint,
        tickets: quantity.value,
      });
      return { replay: false, idempotencyKeyId: idempotency?.id || null, saga };
    });
  }

  async confirm({ claim, quote, userId, eventId, tickets, totalPriceMinor, correlationId }) {
    return this.transaction(async (client) => {
      const saga = await this.bookingRepository.findSagaForUpdate(client, claim.saga.id);
      if (saga.status === 'confirmed') return this.bookingRepository.findByReservationId(client, saga.reservationId);
      const bookedAt = this.clock.now();
      const booking = await this.bookingRepository.insertBooking(client, {
        eventId,
        userId,
        tickets,
        unitPriceMinor: Number(quote.unitPriceMinor),
        totalPriceMinor,
        currency: quote.currency || 'INR',
        bookedAt,
        reservationId: saga.reservationId,
        eventName: quote.name,
        eventCode: quote.eventCode,
        startsAt: quote.startsAt,
      });
      await this.bookingRepository.markSagaConfirmed(client, saga.id);
      await this.outboxRepository.add(client, {
        eventId: randomUUID(),
        eventType: 'BookingConfirmed',
        version: 1,
        occurredAt: bookedAt.toISOString(),
        aggregateId: booking.id,
        correlationId: correlationId || null,
        payload: {
          bookingId: booking.id,
          eventId,
          userId,
          tickets,
          totalPriceMinor,
        },
      });
      await this.bookingRepository.storeIdempotencyResponse(client, saga.idempotencyKeyId, 201, booking);
      return booking;
    });
  }

  async compensate(claim, tickets) {
    if (!claim.saga) return;
    try {
      await this.inventoryClient.release({ reservationId: claim.saga.reservationId, tickets });
    } finally {
      await this.transaction(async (client) => {
        await this.bookingRepository.deleteSaga(client, claim.saga.id);
        await this.bookingRepository.deleteIdempotency(client, claim.idempotencyKeyId);
      });
    }
  }
}

module.exports = { CreateBookingUseCase };
