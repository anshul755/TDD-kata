class AppError extends Error {
  constructor(code, message, httpStatus = 500) {
    super(message);
    this.name = this.constructor.name;
    this.code = code;
    this.httpStatus = httpStatus;
    Error.captureStackTrace?.(this, this.constructor);
  }
}

module.exports = { AppError };
