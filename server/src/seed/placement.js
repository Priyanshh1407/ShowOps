// Where each item physically sits, as seed data. Plan coordinates, looking down at the venue
// with the audience at the bottom: x runs 0-100 from the left of the plan to the right
// (so the left edge is stage right, the right edge is stage left), y runs 0-100 from the
// back wall (0) to the back of the FOH area (100). The stage fills roughly y 8-48.

const round = (n) => Math.round(n * 10) / 10;

// `codes` spread evenly along one line, e.g. a truss.
function row(codes, { y, x0, x1, zone }) {
  const out = {};
  codes.forEach((code, i) => {
    const x = codes.length === 1 ? (x0 + x1) / 2 : x0 + ((x1 - x0) * i) / (codes.length - 1);
    out[code] = { position: { x: round(x), y: round(y) }, zone };
  });
  return out;
}

// `codes` spread evenly down one column, e.g. a stack of racks in a wing or a line array.
function col(codes, { x, y0, y1, zone }) {
  const out = {};
  codes.forEach((code, i) => {
    const y = codes.length === 1 ? (y0 + y1) / 2 : y0 + ((y1 - y0) * i) / (codes.length - 1);
    out[code] = { position: { x: round(x), y: round(y) }, zone };
  });
  return out;
}

// One item at a fixed spot.
const at = (code, x, y, zone) => ({ [code]: { position: { x, y }, zone } });

// Items listed in `placement` get position and zone; anything missing is a seed bug, so say so.
function applyPlacement(equipment, placement, label) {
  const missing = equipment.filter((e) => !placement[e.code]).map((e) => e.code);
  if (missing.length) throw new Error(`${label}: no placement for ${missing.join(', ')}`);
  return equipment.map((e) => ({ ...e, ...placement[e.code] }));
}

module.exports = { row, col, at, applyPlacement };
