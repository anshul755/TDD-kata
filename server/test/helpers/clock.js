function asDate(value) {
  const date = value instanceof Date ? new Date(value.getTime()) : new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new TypeError('MutableClock requires a valid date.');
  }
  return date;
}

class MutableClock {
  constructor(initialTime = new Date()) {
    this.currentTime = asDate(initialTime);
  }

  now() {
    return new Date(this.currentTime.getTime());
  }

  set(value) {
    this.currentTime = asDate(value);
  }

  advance(milliseconds) {
    if (!Number.isFinite(milliseconds)) {
      throw new TypeError('MutableClock.advance requires a finite number of milliseconds.');
    }
    this.currentTime = new Date(this.currentTime.getTime() + milliseconds);
  }
}

module.exports = { MutableClock };
