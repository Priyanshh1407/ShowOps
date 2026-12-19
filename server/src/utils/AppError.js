// The one error type services throw on purpose. The error middleware turns it
// into { error: { code, message, details } } with the given HTTP status.
class AppError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

module.exports = AppError;
