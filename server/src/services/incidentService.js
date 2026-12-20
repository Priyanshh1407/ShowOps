const Incident = require('../models/Incident');
const Equipment = require('../models/Equipment');
const Runbook = require('../models/Runbook');
const AppError = require('../utils/AppError');
const { transition, OPEN_STATUSES, TRANSITIONS } = require('../engine/incidentState');
const { getShowOr404 } = require('./showService');
const { assertRefsInShow } = require('./equipmentService');
const { computeForShow } = require('./blastRadiusService');
const Cue = require('../models/Cue');
const { computeBlastRadius } = require('../engine/blastRadius');
const runbookService = require('./runbookService');

const SEVERITY_RANK = { SEV1: 0, SEV2: 1, SEV3: 2 };

// Incidents that are still damaging cues (a mitigated one has been worked around).
const LIVE_STATUSES = ['detected', 'acknowledged', 'mitigating'];

// The blast radius saved on an incident is a frozen record of what the crew saw (the spec says it is
// never recomputed). `liveRadius` is the same calculation run again on the rig as it is right now,
// so a light plugged in after the failure, or a cue edited since, is reflected. Computed on read, so
// it can never be stale, and the rig is loaded once for all open incidents.
async function attachLiveRadius(show, incidents) {
  const open = incidents.filter((i) => LIVE_STATUSES.includes(i.status));
  if (!open.length) return incidents.map((i) => ({ ...i, liveRadius: null }));

  const [equipment, cues] = await Promise.all([
    Equipment.find({ showId: show._id }).lean(),
    Cue.find({ showId: show._id }).lean(),
  ]);
  const live = new Map(
    open.map((i) => {
      const r = computeBlastRadius({
        equipment,
        cues,
        failedId: i.equipmentId,
        currentCue: show.currentCue,
        failureMode: i.failureMode,
      });
      return [
        String(i._id),
        {
          severity: r.severity,
          affectedEquipment: r.affectedEquipment,
          blockedCues: r.blockedCues,
          degradedCues: r.degradedCues,
          nextAffectedCue: r.nextAffectedCue,
          secondsUntilImpact: r.secondsUntilImpact,
          backupSuggested: r.backupSuggested,
          reasons: r.reasons,
        },
      ];
    }),
  );
  return incidents.map((i) => ({ ...i, liveRadius: live.get(String(i._id)) || null }));
}

async function getIncidentOr404(id) {
  const incident = await Incident.findById(id).lean();
  if (!incident)
    throw new AppError(404, 'NOT_FOUND', 'Incident not found', { incidentId: String(id) });
  return incident;
}

async function create(showId, { equipmentId, failureMode, severity }) {
  const show = await getShowOr404(showId);
  await assertRefsInShow([equipmentId], show._id, 'equipmentId');

  // Atomic claim: only an 'ok' item can be marked failed, so two simultaneous
  // requests (a double-click) cannot both open an incident on it.
  const failed = await Equipment.findOneAndUpdate(
    { _id: equipmentId, status: 'ok' },
    { status: 'failed' },
    { new: true },
  );
  if (!failed) {
    throw new AppError(409, 'ALREADY_FAILED', 'This equipment already has an open incident', {
      equipmentId,
    });
  }

  try {
    const radius = await computeForShow(show, { failedId: equipmentId, failureMode });
    const runbook = await runbookService.match(failed.type, failureMode);
    const finalSeverity = severity ?? radius.severity;
    const now = new Date();

    return await Incident.create({
      showId: show._id,
      equipmentId,
      failureMode,
      severity: finalSeverity,
      severityOverridden: finalSeverity !== radius.severity,
      cueAtDetection: show.currentCue,
      timestamps: { detectedAt: now },
      runbookId: runbook ? runbook._id : null,
      blastRadius: {
        affectedEquipment: radius.affectedEquipment,
        blockedCues: radius.blockedCues,
        degradedCues: radius.degradedCues,
        nextAffectedCue: radius.nextAffectedCue,
        secondsUntilImpact: radius.secondsUntilImpact,
        backupSuggested: radius.backupSuggested,
        reasons: radius.reasons,
      },
      timeline: [
        {
          at: now,
          kind: 'status',
          text: `detected: ${failed.code} ${failureMode} at cue ${show.currentCue}, ${finalSeverity}`,
        },
      ],
    });
  } catch (err) {
    // Release the claim so the equipment is not stuck as failed with no incident.
    await Equipment.updateOne({ _id: equipmentId }, { status: 'ok' });
    throw err;
  }
}

// Open first, then SEV1 first, then newest.
async function list(showId, query) {
  const show = await getShowOr404(showId);
  const incidents = await Incident.find({ showId: show._id, ...query }).lean();

  const equipment = await Equipment.find(
    { _id: { $in: incidents.map((i) => i.equipmentId) } },
    'code name type department',
  ).lean();
  const byId = new Map(equipment.map((e) => [String(e._id), e]));

  const isOpen = (i) => (OPEN_STATUSES.includes(i.status) ? 0 : 1);
  const rows = incidents
    .sort(
      (a, b) =>
        isOpen(a) - isOpen(b) ||
        SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] ||
        new Date(b.timestamps.detectedAt) - new Date(a.timestamps.detectedAt),
    )
    .map((i) => ({ ...i, equipment: byId.get(String(i.equipmentId)) || null }));
  return attachLiveRadius(show, rows);
}

async function get(id) {
  const incident = await getIncidentOr404(id);
  const [equipment, runbook] = await Promise.all([
    Equipment.findById(incident.equipmentId).lean(),
    incident.runbookId ? Runbook.findById(incident.runbookId).lean() : null,
  ]);
  const show = await getShowOr404(incident.showId);
  const [withLive] = await attachLiveRadius(show, [incident]);
  return { ...withLive, equipment, runbook };
}

async function changeStatus(id, { to, note }) {
  const incident = await getIncidentOr404(id);
  const runbook = incident.runbookId ? await Runbook.findById(incident.runbookId).lean() : null;

  const result = transition(incident, to, {
    note,
    runbookStepCount: runbook ? runbook.steps.length : 0,
  });

  const $set = { status: result.status, timestamps: result.timestamps };
  if (result.mitigationNote) $set.mitigationNote = result.mitigationNote;

  // Only applies if nobody moved the incident since we read it (e.g. a stale second tab).
  const updated = await Incident.findOneAndUpdate(
    { _id: incident._id, status: incident.status },
    { $set, $push: { timeline: result.timelineEntry } },
    { new: true },
  );
  if (!updated) {
    const current = await getIncidentOr404(id);
    throw new AppError(409, 'INVALID_TRANSITION', 'The incident changed meanwhile; reload it', {
      from: current.status,
      to,
      allowed: TRANSITIONS[current.status],
    });
  }

  if (result.equipmentRecovered) {
    await Equipment.updateOne({ _id: incident.equipmentId }, { status: 'ok' });
  }
  return updated;
}

async function addNote(id, { text }) {
  const updated = await Incident.findByIdAndUpdate(
    id,
    { $push: { timeline: { at: new Date(), kind: 'note', text } } },
    { new: true },
  );
  if (!updated)
    throw new AppError(404, 'NOT_FOUND', 'Incident not found', { incidentId: String(id) });
  return updated;
}

// Idempotent: the update only matches if the step is not ticked yet.
async function tickStep(id, { stepIndex }) {
  const incident = await getIncidentOr404(id);
  const runbook = incident.runbookId ? await Runbook.findById(incident.runbookId).lean() : null;
  if (!runbook) {
    throw new AppError(400, 'VALIDATION_ERROR', 'This incident has no runbook', {
      stepIndex: 'No runbook attached',
    });
  }
  if (stepIndex >= runbook.steps.length) {
    throw new AppError(400, 'VALIDATION_ERROR', 'No such runbook step', {
      stepIndex: `Must be between 0 and ${runbook.steps.length - 1}`,
    });
  }

  const now = new Date();
  const updated = await Incident.findOneAndUpdate(
    { _id: incident._id, 'runbookProgress.stepIndex': { $ne: stepIndex } },
    {
      $push: {
        runbookProgress: { stepIndex, doneAt: now },
        timeline: {
          at: now,
          kind: 'runbook_step',
          text: `Step ${stepIndex + 1} done: ${runbook.steps[stepIndex]}`,
        },
      },
    },
    { new: true },
  );
  return updated || Incident.findById(incident._id);
}

module.exports = { create, list, get, changeStatus, addNote, tickStep };
