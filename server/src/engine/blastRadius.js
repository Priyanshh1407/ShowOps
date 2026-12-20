'use strict';

// Pure blast-radius engine: plain objects in, a result out. No Express, no
// Mongoose, no I/O, and the inputs are never modified. The same function serves
// the what-if preview and incident creation, and is unit-tested without a DB.

const SEV1_WINDOW_SEC = 120;

/**
 * @param {object}   input
 * @param {object[]} input.equipment   every item in the show: { _id, code, feeds[], status?, backup? }
 * @param {object[]} input.cues        every cue in the show: { number, startOffsetSec, fixtures[], criticalFixtures[] }
 * @param {*}        input.failedId    _id of the failed item
 * @param {number}   input.currentCue  cue pointer, 0 = pre-show
 * @param {string}   input.failureMode e.g. 'no_output', 'overheat'
 */
function computeBlastRadius({ equipment, cues, failedId, currentCue, failureMode }) {
  const byId = new Map(equipment.map((e) => [String(e._id), e]));
  const failed = String(failedId);
  if (!byId.has(failed)) throw new Error(`Equipment ${failed} is not in the rig`);
  const codeOf = (id) => byId.get(id).code;

  // Rule 1: BFS downstream along `feeds`. Every input is required, so anything
  // reachable from the failed item is affected. The `affected` set doubles as the
  // visited set: an item reached by two paths (MH-1 via PD-2 and via DMX-U1) is
  // added once, and a loop could never make this run forever.
  const affected = new Set([failed]);
  const parent = new Map(); // child id -> the item it was first reached from, for reasons
  const queue = [failed];
  while (queue.length) {
    const id = queue.shift();
    for (const child of byId.get(id).feeds || []) {
      const c = String(child);
      if (!byId.has(c) || affected.has(c)) continue;
      affected.add(c);
      parent.set(c, id);
      queue.push(c);
    }
  }

  // Rule 2: only cues from the current one onwards count (pre-show = 0 = all).
  const window = cues.filter((c) => c.number >= currentCue).sort((a, b) => a.number - b.number);
  const current = window.find((c) => c.number === currentCue);
  const currentOffset = current ? current.startOffsetSec : 0;
  const secondsFromNow = (cue) => Math.max(0, cue.startOffsetSec - currentOffset);

  // "PAR-4 fed by DIM-3", or "MH-3 failed" when the fixture itself is the failure.
  function describe(id) {
    return parent.has(id)
      ? `${codeOf(id)} fed by ${codeOf(parent.get(id))}`
      : `${codeOf(id)} failed`;
  }

  // Rules 3-5 for one affected set. A function so the same logic also answers
  // "what if the backup took over" (rule 6) with an empty affected set.
  function assess(affectedSet, mode) {
    // Rule 3: classify each cue in the window.
    const blocked = [];
    const degraded = [];
    const cueReasons = [];
    for (const cue of window) {
      const hit = cue.fixtures.filter((f) => affectedSet.has(String(f)));
      const critHit = cue.criticalFixtures.find((f) => affectedSet.has(String(f)));

      if (critHit !== undefined) {
        blocked.push(cue);
        cueReasons.push(`Cue ${cue.number} BLOCKED: critical fixture ${describe(String(critHit))}`);
      } else if (hit.length && hit.length === cue.fixtures.length) {
        blocked.push(cue);
        cueReasons.push(`Cue ${cue.number} BLOCKED: all ${hit.length} fixtures affected`);
      } else if (hit.length) {
        degraded.push(cue);
        cueReasons.push(
          `Cue ${cue.number} DEGRADED: ${hit.length} of ${cue.fixtures.length} fixtures affected`,
        );
      }
    }

    // Rule 4: urgency. The window is sorted, so the first affected cue is the next one.
    const next = window.find((c) => blocked.includes(c) || degraded.includes(c)) || null;
    const firstBlocked = blocked[0] || null;

    // Rule 5: severity, most serious first.
    let severity;
    let severityReason;
    if (mode === 'overheat') {
      severity = 'SEV1';
      severityReason = 'overheat is a fire risk';
    } else if (current && blocked.includes(current)) {
      severity = 'SEV1';
      severityReason = `current cue ${current.number} is blocked`;
    } else if (firstBlocked && secondsFromNow(firstBlocked) <= SEV1_WINDOW_SEC) {
      severity = 'SEV1';
      severityReason = `blocked cue ${firstBlocked.number} starts in ${secondsFromNow(firstBlocked)} s`;
    } else if (firstBlocked) {
      severity = 'SEV2';
      severityReason = `blocked cue ${firstBlocked.number} starts in ${secondsFromNow(firstBlocked)} s`;
    } else {
      severity = 'SEV3';
      severityReason = degraded.length ? 'degraded cues only' : 'no upcoming cue is affected';
    }

    return {
      blockedCues: blocked.map((c) => c.number),
      degradedCues: degraded.map((c) => c.number),
      nextAffectedCue: next ? next.number : null,
      secondsUntilImpact: next ? secondsFromNow(next) : null,
      severity,
      severityReason,
      cueReasons,
    };
  }

  const main = assess(affected, failureMode);

  // Rule 6: suggest the failed item's backup when it is usable: status ok, not itself
  // affected, and none of its parents (the items that feed it) has failed. The failed
  // item counts as failed even in a what-if preview, where nothing is marked yet.
  let backupSuggested = null;
  let withBackup = null;
  const backupRef = byId.get(failed).backup;
  const backupId = backupRef ? String(backupRef) : null;
  const backup = backupId ? byId.get(backupId) : null;
  if (backup && (backup.status || 'ok') === 'ok' && !affected.has(backupId)) {
    const parentFailed = equipment.some(
      (e) =>
        (e.feeds || []).map(String).includes(backupId) &&
        (String(e._id) === failed || e.status === 'failed'),
    );
    if (!parentFailed) {
      backupSuggested = backup.code;
      // The backup takes over the failed item's role, so nothing downstream is lost.
      const { severityReason: _s, cueReasons: _c, ...rest } = assess(new Set(), null);
      withBackup = { affectedEquipment: [], ...rest };
    }
  }

  // Rule 7: human-readable lines, shown on the incident page and in the report.
  const affectedEquipment = [...affected].map(codeOf);
  const reasons = [
    `${codeOf(failed)} failed (${failureMode}): ${affectedEquipment.length - 1} downstream items affected`,
    ...main.cueReasons,
  ];
  if (backupSuggested) {
    reasons.push(`Backup ${backupSuggested} available: with backup, no cue is affected`);
  }
  reasons.push(`${main.severity}: ${main.severityReason}`);

  return {
    affectedEquipment,
    blockedCues: main.blockedCues,
    degradedCues: main.degradedCues,
    nextAffectedCue: main.nextAffectedCue,
    secondsUntilImpact: main.secondsUntilImpact,
    severity: main.severity,
    backupSuggested,
    withBackup,
    reasons,
  };
}

module.exports = { computeBlastRadius, SEV1_WINDOW_SEC };
