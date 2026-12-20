const { z } = require('zod');
const { objectId } = require('./common');

const fields = {
  number: z.number().int().min(1),
  label: z.string().trim().min(1).max(120),
  startOffsetSec: z.number().min(0),
  fixtures: z.array(objectId).max(200),
  criticalFixtures: z.array(objectId).max(200),
};

const createCue = z.object({
  ...fields,
  fixtures: fields.fixtures.default([]),
  criticalFixtures: fields.criticalFixtures.default([]),
});

const updateCue = z
  .object(fields)
  .partial()
  .refine((body) => Object.keys(body).length > 0, 'Send at least one field to update');

const listCuesQuery = z.object({
  from: z.coerce.number().int().min(0).optional(),
  to: z.coerce.number().int().min(0).optional(),
});

// Replace one fixture with another in the chosen cues only.
const swapFixture = z
  .object({
    fromId: objectId,
    toId: objectId,
    cueIds: z.array(objectId).min(1).max(500),
  })
  .refine((b) => b.fromId !== b.toId, {
    message: 'Pick a different fixture to swap in',
    path: ['toId'],
  });

module.exports = { createCue, updateCue, listCuesQuery, swapFixture };
