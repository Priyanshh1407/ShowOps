const mongoose = require('mongoose');

// Matched by equipment type + failure mode. failureMode is free text (no enum)
// because 'generic' is a valid fallback runbook.
const runbookSchema = new mongoose.Schema({
  equipmentType: { type: String, required: true },
  failureMode: { type: String, required: true },
  title: { type: String, required: true },
  steps: {
    type: [{ type: String, required: true }],
    validate: {
      validator: (steps) => steps.length >= 1 && steps.length <= 12,
      message: 'A runbook needs 1 to 12 steps',
    },
  },
});

runbookSchema.index({ equipmentType: 1, failureMode: 1 }, { unique: true });

module.exports = mongoose.model('Runbook', runbookSchema);
