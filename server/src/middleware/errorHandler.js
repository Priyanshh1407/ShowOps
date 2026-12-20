const crypto = require('crypto');
const mongoose = require('mongoose');
const { ZodError } = require('zod');
const AppError = require('../utils/AppError');
const { INVALID_ID_MESSAGE } = require('../validators/common');

// Turns a list of issues into { 'field.path': 'message' }, e.g. { type: 'Required' }.
function fieldDetails(issues) {
  const details = {};
  for (const issue of issues) {
    const key = issue.path.length ? issue.path.join('.') : '_';
    if (!details[key]) details[key] = issue.message;
  }
  return details;
}

// Maps any thrown error to { status, code, message, details }.
function toErrorBody(err) {
  if (err instanceof AppError) {
    return { status: err.status, code: err.code, message: err.message, details: err.details };
  }

  if (err instanceof ZodError) {
    const allBadIds = err.issues.every((i) => i.message === INVALID_ID_MESSAGE);
    return allBadIds
      ? {
          status: 400,
          code: 'INVALID_ID',
          message: 'Malformed id',
          details: fieldDetails(err.issues),
        }
      : {
          status: 400,
          code: 'VALIDATION_ERROR',
          message: 'Request validation failed',
          details: fieldDetails(err.issues),
        };
  }

  if (err instanceof mongoose.Error.CastError) {
    return {
      status: 400,
      code: 'INVALID_ID',
      message: `Malformed value for ${err.path}`,
      details: { [err.path]: String(err.value) },
    };
  }

  // Safety net: a model-level rule (e.g. runbook step count) slipped past Zod.
  if (err instanceof mongoose.Error.ValidationError) {
    const details = {};
    for (const [path, e] of Object.entries(err.errors)) details[path] = e.message;
    return { status: 400, code: 'VALIDATION_ERROR', message: 'Request validation failed', details };
  }

  // Duplicate key on a unique index, e.g. equipment code or cue number per show.
  if (err && err.code === 11000) {
    return {
      status: 409,
      code: 'DUPLICATE',
      message: 'A record with these values already exists',
      details: err.keyValue,
    };
  }

  // Malformed JSON body, raised by express.json().
  if (err && err.type === 'entity.parse.failed') {
    return { status: 400, code: 'VALIDATION_ERROR', message: 'Malformed JSON body' };
  }

  // Body bigger than the 100kb limit in app.js, raised by express.json().
  if (err && err.type === 'entity.too.large') {
    return { status: 413, code: 'PAYLOAD_TOO_LARGE', message: 'Request body is too large' };
  }

  return null;
}

// eslint-disable-next-line no-unused-vars -- Express needs all four args to treat this as an error handler
function errorHandler(err, req, res, next) {
  const known = toErrorBody(err);
  if (known) {
    const { status, code, message, details } = known;
    return res.status(status).json({ error: { code, message, ...(details && { details }) } });
  }

  // Unexpected: log the full error with an id, send only the id. Never the stack.
  const requestId = crypto.randomUUID();
  console.error(`[${requestId}] ${req.method} ${req.originalUrl}`, err);
  return res.status(500).json({
    error: { code: 'INTERNAL', message: 'Something went wrong', details: { requestId } },
  });
}

module.exports = errorHandler;
