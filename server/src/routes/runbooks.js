const express = require('express');
const validate = require('../middleware/validate');
const v = require('../validators/runbooks');
const c = require('../controllers/runbookController');

const router = express.Router();

router.get('/runbooks', c.list);
router.post('/runbooks', validate({ body: v.createRunbook }), c.create);

module.exports = router;
