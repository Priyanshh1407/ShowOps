const express = require('express');
const validate = require('../middleware/validate');
const { idParams } = require('../validators/common');
const v = require('../validators/incidents');
const c = require('../controllers/incidentController');

const router = express.Router();

router.post(
  '/shows/:id/blast-radius/preview',
  validate({ params: idParams, body: v.preview }),
  c.preview,
);
router.post(
  '/shows/:id/incidents',
  validate({ params: idParams, body: v.createIncident }),
  c.create,
);
router.get(
  '/shows/:id/incidents',
  validate({ params: idParams, query: v.listIncidentsQuery }),
  c.list,
);
router.get('/incidents/:id', validate({ params: idParams }), c.get);
router.patch(
  '/incidents/:id/status',
  validate({ params: idParams, body: v.changeStatus }),
  c.changeStatus,
);
router.post('/incidents/:id/timeline', validate({ params: idParams, body: v.addNote }), c.addNote);
router.patch(
  '/incidents/:id/runbook-step',
  validate({ params: idParams, body: v.tickStep }),
  c.tickStep,
);

module.exports = router;
