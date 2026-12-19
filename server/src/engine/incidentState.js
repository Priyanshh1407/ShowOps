'use strict';

// Incident lifecycle as pure functions. `transition` decides whether a move is
// allowed and what changes; it never modifies the incident and never touches the
// database. The service applies the result and saves it.

const AppError = require('../utils/AppError');

const TRANSITIONS = {
  detected: ['acknowledged'],
  acknowledged: ['mitigating'],
  mitigating: ['mitigated'],
  mitigated: ['resolved', 'mitigating'], // back to mitigating if the workaround fails
  resolved: ['reviewed'],
  reviewed: [],
};

const OPEN_STATUSES = ['detected', 'acknowledged', 'mitigating', 'mitigated'];

// True when every step 0..stepCount-1 has been ticked.
function runbookComplete(progress = [], stepCount = 0) {
  if (!stepCount) return false;
  const done = new Set(progress.map((p) => p.stepIndex));
  for (let i = 0; i < stepCount; i += 1) if (!done.has(i)) return false;
  return true;
}

/**
 * @param {object} incident  { status, timestamps, mitigationNote, runbookProgress }
 * @param {string} to        target status
 * @param {object} options   note: optional text; now: Date; runbookStepCount: steps in the attached runbook
 * @returns {{ status, timestamps, mitigationNote, timelineEntry, equipmentRecovered }}
 */
function transition(incident, to, { note, now = new Date(), runbookStepCount = 0 } = {}) {
  const from = incident.status;
  const allowed = TRANSITIONS[from] ?? [];
  if (!allowed.includes(to)) {
    throw new AppError(409, 'INVALID_TRANSITION', `Cannot move from ${from} to ${to}`, {
      from,
      to,
      allowed,
    });
  }

  // A note sent while mitigating or resolving is the mitigation note.
  const mitigationNote =
    (to === 'mitigated' || to === 'resolved') && note ? note : incident.mitigationNote;

  if (
    to === 'resolved' &&
    !mitigationNote &&
    !runbookComplete(incident.runbookProgress, runbookStepCount)
  ) {
    throw new AppError(
      409,
      'RESOLVE_PRECONDITION',
      'Add a mitigation note or finish the runbook first',
    );
  }

  // Stamp each state once: re-entering mitigating keeps the first time.
  const key = `${to}At`;
  const timestamps = { ...(incident.timestamps || {}) };
  if (!timestamps[key]) timestamps[key] = now;

  return {
    status: to,
    timestamps,
    mitigationNote,
    timelineEntry: { at: now, kind: 'status', text: `${from} -> ${to}${note ? `: ${note}` : ''}` },
    equipmentRecovered: to === 'resolved',
  };
}

// Mean of (end - detectedAt) in whole seconds over incidents that have both; null if none.
function meanSeconds(incidents, endKey) {
  const durations = incidents
    .map((i) => i.timestamps || {})
    .filter((t) => t.detectedAt && t[endKey])
    .map((t) => (new Date(t[endKey]) - new Date(t.detectedAt)) / 1000);
  if (!durations.length) return null;
  return Math.round(durations.reduce((a, b) => a + b, 0) / durations.length);
}

/**
 * MTTA / MTTM / MTTR in seconds. Each metric averages only the incidents that
 * reached that point, so open incidents never count towards MTTR.
 */
function computeMetrics(incidents) {
  return {
    count: incidents.length,
    openCount: incidents.filter((i) => OPEN_STATUSES.includes(i.status)).length,
    mttaSec: meanSeconds(incidents, 'acknowledgedAt'),
    mttmSec: meanSeconds(incidents, 'mitigatedAt'),
    mttrSec: meanSeconds(incidents, 'resolvedAt'),
  };
}

module.exports = { TRANSITIONS, OPEN_STATUSES, transition, runbookComplete, computeMetrics };
