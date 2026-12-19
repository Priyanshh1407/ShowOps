const { findCycle } = require('../../src/engine/cycle');
const { EQUIPMENT } = require('../../src/seed/data');

// Tiny graphs: each item's code is its _id.
const node = (code, feeds = []) => ({ _id: code, code, feeds });

describe('findCycle', () => {
  it('finds A -> B -> A and returns the path', () => {
    const equipment = [node('A', ['B']), node('B', ['A'])];

    expect(findCycle(equipment, 'A')).toEqual(['A', 'B', 'A']);
  });

  it('finds a longer loop that returns to the start: DIM-3 -> PAR-1 -> DIM-3', () => {
    const equipment = [
      node('DMX-U2', ['DIM-3']),
      node('DIM-3', ['PAR-1']),
      node('PAR-1', ['DIM-3']),
    ];

    expect(findCycle(equipment, 'DIM-3')).toEqual(['DIM-3', 'PAR-1', 'DIM-3']);
  });

  it('finds an item that feeds itself', () => {
    expect(findCycle([node('A', ['A'])], 'A')).toEqual(['A', 'A']);
  });

  it('returns null for a diamond: two paths to one node is not a cycle', () => {
    // A feeds B and C, both feed D (like PD-2 and DMX-U1 both feeding MH-1).
    const equipment = [node('A', ['B', 'C']), node('B', ['D']), node('C', ['D']), node('D')];

    expect(findCycle(equipment, 'A')).toBeNull();
  });

  it('only reports a loop through the start node', () => {
    // B <-> C loop exists, but it does not come back to A.
    const equipment = [node('A', ['B']), node('B', ['C']), node('C', ['B'])];

    expect(findCycle(equipment, 'A')).toBeNull();
  });

  it('finds no cycle from any item in the seed rig', () => {
    const equipment = EQUIPMENT.map((e) => ({ ...e, _id: e.code }));

    for (const item of equipment) {
      expect(findCycle(equipment, item.code)).toBeNull();
    }
  });
});
