const systemClock = Object.freeze({
  now() {
    return new Date();
  },
});

module.exports = { systemClock };
