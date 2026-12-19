const AppError = require('../utils/AppError');

// Runs only when no route matched: unknown paths get the standard error shape.
const notFound = (req, res, next) => {
  next(new AppError(404, 'NOT_FOUND', `Route ${req.method} ${req.originalUrl} not found`));
};

module.exports = notFound;
