import { api } from './api.js';

// Wiring lives on the feeder (it owns the `feeds` list), so connecting an item to its power
// means editing the feeders' lists. `poweredIds` is the full set of feeders the item should have.
export async function wireItem(itemId, poweredIds, equipment) {
  for (const feeder of equipment) {
    const has = feeder.feeds.includes(itemId);
    const wants = poweredIds.includes(feeder._id);
    if (has === wants) continue;
    const feeds = wants ? [...feeder.feeds, itemId] : feeder.feeds.filter((id) => id !== itemId);
    await api.updateEquipment(feeder._id, { feeds });
  }
}

// The server refuses to delete something another item still feeds, so unplug it first. If the
// delete is then refused for another reason (a cue, a backup, an open incident), plug it back in.
export async function removeEquipment(item, equipment) {
  const feeders = equipment.filter((e) => e.feeds.includes(item._id));
  for (const f of feeders) {
    await api.updateEquipment(f._id, { feeds: f.feeds.filter((id) => id !== item._id) });
  }
  try {
    await api.deleteEquipment(item._id);
  } catch (err) {
    for (const f of feeders) await api.updateEquipment(f._id, { feeds: f.feeds });
    throw err;
  }
}

// Types a cue can list (matches the server's CUE_FIXTURE_TYPES).
export const CUE_TYPES = ['fixture', 'led_wall'];
