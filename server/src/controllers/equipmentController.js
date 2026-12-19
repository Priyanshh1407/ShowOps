const asyncHandler = require('../middleware/asyncHandler');
const equipmentService = require('../services/equipmentService');

module.exports = {
  create: asyncHandler(async (req, res) => {
    res.status(201).json({ data: await equipmentService.create(req.params.id, req.body) });
  }),
  list: asyncHandler(async (req, res) => {
    res.json({ data: await equipmentService.list(req.params.id, req.query) });
  }),
  update: asyncHandler(async (req, res) => {
    res.json({ data: await equipmentService.update(req.params.id, req.body) });
  }),
  remove: asyncHandler(async (req, res) => {
    await equipmentService.remove(req.params.id);
    res.status(204).end();
  }),
};
