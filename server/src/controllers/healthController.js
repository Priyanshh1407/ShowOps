const asyncHandler = require('../middleware/asyncHandler');
const healthService = require('../services/healthService');

const getHealth = asyncHandler(async (req, res) => {
  const health = await healthService.getHealth();
  res.status(health.db === 'connected' ? 200 : 503).json({ data: health });
});

module.exports = { getHealth };
