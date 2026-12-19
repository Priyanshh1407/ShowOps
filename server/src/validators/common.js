const { z } = require('zod');

// Shared message lets errorHandler tell "malformed id" (400 INVALID_ID)
// apart from other validation failures (400 VALIDATION_ERROR).
const INVALID_ID_MESSAGE = 'Invalid id';

const objectId = z.string().regex(/^[a-f\d]{24}$/i, INVALID_ID_MESSAGE);

// For every route with an :id path parameter.
const idParams = z.object({ id: objectId });

module.exports = { objectId, idParams, INVALID_ID_MESSAGE };
