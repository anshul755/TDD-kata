const { InvalidTicketQuantityError } = require('./errors');

class TicketQuantity {
  constructor(value) {
    this.value = value;
    Object.freeze(this);
  }

  static create(value, { max }) {
    if (!Number.isSafeInteger(value) || value < 1 || value > max) {
      throw new InvalidTicketQuantityError();
    }
    return new TicketQuantity(value);
  }
}

function calculateTotal(unitPriceMinor, quantity) {
  const quantityValue = quantity instanceof TicketQuantity ? quantity.value : quantity;
  if (!Number.isSafeInteger(unitPriceMinor) || unitPriceMinor < 0) {
    throw new RangeError('Unit price must be a non-negative safe integer in paise.');
  }
  if (!Number.isSafeInteger(quantityValue) || quantityValue < 1) {
    throw new RangeError('Ticket quantity must be a positive safe integer.');
  }
  const total = unitPriceMinor * quantityValue;
  if (!Number.isSafeInteger(total)) {
    throw new RangeError('Total price exceeds the safe integer range.');
  }
  return total;
}

module.exports = { TicketQuantity, calculateTotal };
