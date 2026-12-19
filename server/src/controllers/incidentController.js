const asyncHandler = require('../middleware/asyncHandler');
const incidentService = require('../services/incidentService');
const blastRadiusService = require('../services/blastRadiusService');

module.exports = {
  preview: asyncHandler(async (req, res) => {
    res.json({ data: await blastRadiusService.preview(req.params.id, req.body) });
  }),
  create: asyncHandler(async (req, res) => {
    res.status(201).json({ data: await incidentService.create(req.params.id, req.body) });
  }),
  list: asyncHandler(async (req, res) => {
    res.json({ data: await incidentService.list(req.params.id, req.query) });
  }),
  get: asyncHandler(async (req, res) => {
    res.json({ data: await incidentService.get(req.params.id) });
  }),
  changeStatus: asyncHandler(async (req, res) => {
    res.json({ data: await incidentService.changeStatus(req.params.id, req.body) });
  }),
  addNote: asyncHandler(async (req, res) => {
    res.json({ data: await incidentService.addNote(req.params.id, req.body) });
  }),
  tickStep: asyncHandler(async (req, res) => {
    res.json({ data: await incidentService.tickStep(req.params.id, req.body) });
  }),
};
