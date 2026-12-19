'use strict';

// Pure cycle detector for the rig graph. Called on every feeds change with the
// edited graph applied in memory, before anything is saved. The rig is a DAG
// before the edit, so any new loop must pass through the edited item: that is
// why the search only looks for a path from startId back to startId.

/**
 * @param {object[]} equipment every item in the show: { _id, code, feeds[] }
 * @param {*}        startId   _id of the item whose feeds changed
 * @returns {string[]|null}    the loop as codes, e.g. ['DIM-3', 'PAR-1', 'DIM-3'], or null
 */
function findCycle(equipment, startId) {
  const byId = new Map(equipment.map((e) => [String(e._id), e]));
  const start = String(startId);
  if (!byId.has(start)) return null;

  const path = [start]; // current DFS path, becomes the answer if we get back to start
  const onPath = new Set(path); // stops looping forever in a cycle that skips start
  const done = new Set(); // fully explored, known not to lead back to start

  function visit(id) {
    for (const child of byId.get(id).feeds || []) {
      const c = String(child);
      if (c === start) return [...path, c];
      if (!byId.has(c) || onPath.has(c) || done.has(c)) continue;

      path.push(c);
      onPath.add(c);
      const found = visit(c);
      if (found) return found;
      path.pop();
      onPath.delete(c);
      done.add(c);
    }
    return null;
  }

  const loop = visit(start);
  return loop ? loop.map((id) => byId.get(id).code) : null;
}

module.exports = { findCycle };
