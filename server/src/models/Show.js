const mongoose = require('mongoose');

const showSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 120 },
  venue: { type: String, required: true },
  date: { type: Date, required: true },
  status: { type: String, enum: ['planned', 'live', 'ended'], default: 'planned' },
  currentCue: { type: Number, default: 0 }, // cue number, 0 = pre-show
  startedAt: Date, // set the first time status -> live
  endedAt: Date, // set when status -> ended, cleared again if the show is restarted
});

module.exports = mongoose.model('Show', showSchema);
