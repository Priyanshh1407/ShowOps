const mongoose = require('mongoose');

const { ObjectId } = mongoose.Schema.Types;

// One node in the rig graph. `feeds` lives on the parent and points downstream,
// because the blast-radius engine walks from the failed item towards the fixtures.
// `backup` is a standby item that can take over if this one fails. It is not a `feeds`
// edge, so the cycle check and the downstream search never follow it.
const equipmentSchema = new mongoose.Schema({
  showId: { type: ObjectId, ref: 'Show', required: true, index: true },
  code: { type: String, required: true }, // 'DIM-3', unique per show
  name: { type: String, required: true }, // 'Dimmer pack 3'
  type: {
    type: String,
    required: true,
    enum: ['power', 'dimmer', 'fixture', 'console', 'dmx', 'led_processor', 'led_wall', 'audio'],
  },
  department: { type: String, required: true, enum: ['lighting', 'sound', 'video', 'power'] },
  feeds: [{ type: ObjectId, ref: 'Equipment' }], // downstream items this one powers or drives
  backup: { type: ObjectId, ref: 'Equipment', default: null },
  status: { type: String, enum: ['ok', 'failed'], default: 'ok' },
});

equipmentSchema.index({ showId: 1, code: 1 }, { unique: true });

module.exports = mongoose.model('Equipment', equipmentSchema);
