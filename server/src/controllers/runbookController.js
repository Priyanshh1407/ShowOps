const asyncHandler = require('../middleware/asyncHandler');
const runbookService = require('../services/runbookService');

module.exports = {
  list: asyncHandler(async (req, res) => {
    res.json({ data: await runbookService.list() });
  }),
  create: asyncHandler(async (req, res) => {
    res.status(201).json({ data: await runbookService.create(req.body) });
  }),
};
