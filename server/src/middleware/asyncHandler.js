// Express 4 does not catch rejected promises from async handlers. This wrapper
// forwards any rejection to next(), so it reaches the error middleware.
const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

module.exports = asyncHandler;
