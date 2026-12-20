const express = require('express');
const validate = require('../middleware/validate');
const { idParams } = require('../validators/common');
const v = require('../validators/cues');
const c = require('../controllers/cueController');

const router = express.Router();

router.post('/shows/:id/cues', validate({ params: idParams, body: v.createCue }), c.create);
router.get('/shows/:id/cues', validate({ params: idParams, query: v.listCuesQuery }), c.list);
router.post(
  '/shows/:id/cues/swap-fixture',
  validate({ params: idParams, body: v.swapFixture }),
  c.swapFixture,
);
router.patch('/cues/:id', validate({ params: idParams, body: v.updateCue }), c.update);
router.delete('/cues/:id', validate({ params: idParams }), c.remove);

module.exports = router;
