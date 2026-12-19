const asyncHandler = require('../middleware/asyncHandler');
const showService = require('../services/showService');

// Controllers only read the request and send the response; services hold the logic.
module.exports = {
  create: asyncHandler(async (req, res) => {
    res.status(201).json({ data: await showService.create(req.body) });
  }),
  list: asyncHandler(async (req, res) => {
    res.json({ data: await showService.list(req.query) });
  }),
  get: asyncHandler(async (req, res) => {
    res.json({ data: await showService.get(req.params.id) });
  }),
  update: asyncHandler(async (req, res) => {
    res.json({ data: await showService.update(req.params.id, req.body) });
  }),
  moveCue: asyncHandler(async (req, res) => {
    res.json({ data: await showService.moveCue(req.params.id, req.body) });
  }),
  remove: asyncHandler(async (req, res) => {
    await showService.remove(req.params.id);
    res.status(204).end();
  }),
};
