const { randomUUID } = require('node:crypto');
const {
  AlreadyCancelledError,
  BookingNotFoundError,
  EventStartedError,
  NotBookingOwnerError,
} = require('../domain/errors');

class CancelBookingUseCase {
  constructor({ bookingRepository, outboxRepository, transaction, inventoryClient, clock }) {
    const runTransaction = typeof transaction === 'function'
      ? transaction
      : (callback) => transaction.run(callback);
    Object.assign(this, { bookingRepository, outboxRepository, transaction: runTransaction, inventoryClient, clock });
  }

  async execute({ bookingId, userId, correlationId }) {
    const claim = await this.claim({ bookingId, userId });

    // Inventory owns the reservation and restores seats in its own atomic transaction.
    // A failed Booking finalization leaves this saga pending and safe to resume.
    await this.inventoryClient.release({ reservationId: claim.cancellation.reservationId }, { correlationId });

    return this.transaction(async (client) => {
      const booking = await this.bookingRepository.findByIdForUpdate(client, bookingId);
      if (!booking) throw new BookingNotFoundError();
      if (booking.userId !== userId) throw new NotBookingOwnerError();
      if (booking.status !== 'confirmed') throw new AlreadyCancelledError();

      const cancellation = await this.bookingRepository.findCancellationForUpdate(client, bookingId);
      if (!cancellation) throw new BookingNotFoundError();
      const cancelledAt = cancellation.requestedAt;
      const cancelled = await this.bookingRepository.cancel(client, bookingId, cancelledAt);
      if (!cancelled) throw new AlreadyCancelledError();

      await this.bookingRepository.completeCancellation(client, bookingId, cancelledAt);
      await this.outboxRepository.add(client, {
        eventId: randomUUID(),
        eventType: 'BookingCancelled',
        version: 1,
        occurredAt: cancelledAt.toISOString(),
        aggregateId: bookingId,
        correlationId: correlationId || null,
        payload: {
          bookingId,
          eventId: booking.eventId,
          userId: booking.userId,
          tickets: booking.tickets,
        },
      });
      return cancelled;
    });
  }

  claim({ bookingId, userId }) {
    return this.transaction(async (client) => {
      // This initial read obtains the booking's immutable event snapshot. Booking has no
      // Event Catalog tables to lock; its local booking row serializes cancellation.
      const found = await this.bookingRepository.findById(client, bookingId);
      if (!found) throw new BookingNotFoundError();

      const booking = await this.bookingRepository.findByIdForUpdate(client, bookingId);
      if (!booking) throw new BookingNotFoundError();
      if (booking.userId !== userId) throw new NotBookingOwnerError();
      if (booking.status !== 'confirmed') throw new AlreadyCancelledError();

      let cancellation = await this.bookingRepository.findCancellationForUpdate(client, bookingId);
      if (!cancellation) {
        const requestedAt = this.clock.now();
        if (requestedAt.getTime() >= Date.parse(booking.startsAt)) throw new EventStartedError();
        cancellation = await this.bookingRepository.createCancellation(client, {
          id: randomUUID(),
          bookingId,
          reservationId: booking.reservationId,
          eventId: booking.eventId,
          userId,
          tickets: booking.tickets,
          requestedAt,
        });
      }
      return { booking, cancellation };
    });
  }
}

module.exports = { CancelBookingUseCase };
