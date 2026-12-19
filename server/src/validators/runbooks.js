const { z } = require('zod');
const { EQUIPMENT_TYPES } = require('./equipment');
const { FAILURE_MODES } = require('./incidents');

const createRunbook = z.object({
  equipmentType: z.enum(EQUIPMENT_TYPES),
  failureMode: z.enum([...FAILURE_MODES, 'generic']), // 'generic' is the per-type fallback
  title: z.string().trim().min(1).max(120),
  steps: z.array(z.string().trim().min(1).max(200)).min(1).max(12),
});

module.exports = { createRunbook };
