const { z } = require('zod');

const SHOW_STATUSES = ['planned', 'live', 'ended'];

const createShow = z.object({
  name: z.string().trim().min(1).max(120),
  venue: z.string().trim().min(1).max(200),
  date: z.coerce.date({ error: 'Enter a valid date, e.g. 2027-01-31' }),
});

const updateShow = z
  .object({
    name: z.string().trim().min(1).max(120),
    venue: z.string().trim().min(1).max(200),
    date: z.coerce.date({ error: 'Enter a valid date, e.g. 2027-01-31' }),
    status: z.enum(SHOW_STATUSES),
  })
  .partial()
  .refine((body) => Object.keys(body).length > 0, 'Send at least one field to update');

const listShowsQuery = z.object({ status: z.enum(SHOW_STATUSES).optional() });

// Either jump to a cue ({ cue: 12 }) or step through the list ({ step: 1 | -1 }).
const moveCue = z
  .object({
    cue: z.number().int().min(0).optional(),
    step: z.union([z.literal(1), z.literal(-1)]).optional(),
  })
  .strict()
  .refine((b) => (b.cue === undefined) !== (b.step === undefined), {
    message: 'Send either cue or step, not both',
    path: ['cue'],
  });

module.exports = { createShow, updateShow, listShowsQuery, moveCue };
