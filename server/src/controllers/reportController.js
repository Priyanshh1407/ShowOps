const asyncHandler = require('../middleware/asyncHandler');
const reportService = require('../services/reportService');

module.exports = {
  get: asyncHandler(async (req, res) => {
    res.json({ data: await reportService.getReport(req.params.id) });
  }),
};
