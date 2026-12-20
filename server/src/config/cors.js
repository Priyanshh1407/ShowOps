// CLIENT_ORIGIN settings are easy to get slightly wrong when typed into a hosting dashboard: a trailing
// slash, a space, or two sites separated by a comma. The browser compares origins as exact text, so any
// of those would block every request. Tidy the value once, here, so a harmless typo cannot take the
// site down. Returns the list of allowed origins.
function parseOrigins(raw) {
  const list = String(raw || 'http://localhost:5173')
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  return list.length ? list : ['http://localhost:5173'];
}

module.exports = { parseOrigins };
