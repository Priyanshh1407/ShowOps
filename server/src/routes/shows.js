const express = require('express');
const validate = require('../middleware/validate');
const { idParams } = require('../validators/common');
const v = require('../validators/shows');
const c = require('../controllers/showController');

const router = express.Router();

router.post('/shows', validate({ body: v.createShow }), c.create);
router.get('/shows', validate({ query: v.listShowsQuery }), c.list);
router.get('/shows/:id', validate({ params: idParams }), c.get);
router.patch('/shows/:id', validate({ params: idParams, body: v.updateShow }), c.update);
router.patch('/shows/:id/cue', validate({ params: idParams, body: v.moveCue }), c.moveCue);
router.delete('/shows/:id', validate({ params: idParams }), c.remove);

module.exports = router;
