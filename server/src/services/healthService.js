const mongoose = require('mongoose');

// readyState 1 = connected. A ping proves the server actually answers,
// not just that the driver thinks the socket is open.
async function getHealth() {
  if (mongoose.connection.readyState !== 1) {
    return { status: 'error', db: 'disconnected' };
  }
  try {
    await mongoose.connection.db.admin().ping();
    return { status: 'ok', db: 'connected' };
  } catch {
    return { status: 'error', db: 'disconnected' };
  }
}

module.exports = { getHealth };
