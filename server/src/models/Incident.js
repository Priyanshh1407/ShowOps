const mongoose = require('mongoose');

const { ObjectId } = mongoose.Schema.Types;

const incidentSchema = new mongoose.Schema({
  showId: { type: ObjectId, ref: 'Show', required: true, index: true },
  equipmentId: { type: ObjectId, ref: 'Equipment', required: true },
  failureMode: {
    type: String,
    required: true,
    enum: ['no_output', 'freeze', 'power_loss', 'signal_loss', 'overheat'],
  },
  severity: { type: String, enum: ['SEV1', 'SEV2', 'SEV3'], required: true },
  severityOverridden: { type: Boolean, default: false },
  status: {
    type: String,
    enum: ['detected', 'acknowledged', 'mitigating', 'mitigated', 'resolved', 'reviewed'],
    default: 'detected',
  },
  cueAtDetection: Number,
  timestamps: {
    detectedAt: Date,
    acknowledgedAt: Date,
    mitigatingAt: Date,
    mitigatedAt: Date,
    resolvedAt: Date,
    reviewedAt: Date,
  },
  mitigationNote: String,
  runbookId: { type: ObjectId, ref: 'Runbook', default: null },
  runbookProgress: [{ stepIndex: Number, doneAt: Date }],
  // Snapshot taken at creation and never recomputed, so the report shows
  // what the crew saw even if the rig is edited later.
  blastRadius: {
    affectedEquipment: [String], // codes
    blockedCues: [Number],
    degradedCues: [Number],
    nextAffectedCue: Number,
    secondsUntilImpact: Number,
    backupSuggested: String,
    reasons: [String], // the engine's plain-language lines, shown on the incident page
  },
  // Embedded: always read with its incident and stays small.
  timeline: [
    {
      at: Date,
      kind: { type: String, enum: ['status', 'note', 'runbook_step'] },
      text: String,
    },
  ],
});

module.exports = mongoose.model('Incident', incidentSchema);
