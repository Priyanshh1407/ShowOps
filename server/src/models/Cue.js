const mongoose = require('mongoose');

const { ObjectId } = mongoose.Schema.Types;

const cueSchema = new mongoose.Schema({
  showId: { type: ObjectId, ref: 'Show', required: true, index: true },
  number: { type: Number, required: true }, // unique per show, sortable
  label: { type: String, required: true }, // 'Verse 1 wash'
  startOffsetSec: { type: Number, required: true, min: 0 },
  fixtures: [{ type: ObjectId, ref: 'Equipment' }],
  criticalFixtures: [{ type: ObjectId, ref: 'Equipment' }], // must be a subset of fixtures (checked in the service, 422 NOT_SUBSET)
});

cueSchema.index({ showId: 1, number: 1 }, { unique: true });

module.exports = mongoose.model('Cue', cueSchema);
