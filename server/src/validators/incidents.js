const { z } = require('zod');
const { objectId } = require('./common');

const FAILURE_MODES = ['no_output', 'freeze', 'power_loss', 'signal_loss', 'overheat'];
const SEVERITIES = ['SEV1', 'SEV2', 'SEV3'];
const INCIDENT_STATUSES = [
  'detected',
  'acknowledged',
  'mitigating',
  'mitigated',
  'resolved',
  'reviewed',
];

const preview = z.object({
  equipmentId: objectId,
  failureMode: z.enum(FAILURE_MODES),
});

const createIncident = preview.extend({
  severity: z.enum(SEVERITIES).optional(), // omit to accept the engine's suggestion
});

const listIncidentsQuery = z.object({
  status: z.enum(INCIDENT_STATUSES).optional(),
  severity: z.enum(SEVERITIES).optional(),
});

const changeStatus = z.object({
  to: z.enum(INCIDENT_STATUSES),
  note: z.string().trim().min(1).max(500).optional(),
});

const addNote = z.object({ text: z.string().trim().min(1).max(500) });

const tickStep = z.object({ stepIndex: z.number().int().min(0) });

module.exports = {
  FAILURE_MODES,
  preview,
  createIncident,
  listIncidentsQuery,
  changeStatus,
  addNote,
  tickStep,
};
