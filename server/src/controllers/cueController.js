const asyncHandler = require('../middleware/asyncHandler');
const cueService = require('../services/cueService');

module.exports = {
  create: asyncHandler(async (req, res) => {
    res.status(201).json({ data: await cueService.create(req.params.id, req.body) });
  }),
  list: asyncHandler(async (req, res) => {
    res.json({ data: await cueService.list(req.params.id, req.query) });
  }),
  update: asyncHandler(async (req, res) => {
    res.json({ data: await cueService.update(req.params.id, req.body) });
  }),
  swapFixture: asyncHandler(async (req, res) => {
    res.json({ data: await cueService.swapFixture(req.params.id, req.body) });
  }),
  remove: asyncHandler(async (req, res) => {
    await cueService.remove(req.params.id);
    res.status(204).end();
  }),
};
