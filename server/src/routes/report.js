const express = require('express');
const validate = require('../middleware/validate');
const { idParams } = require('../validators/common');
const c = require('../controllers/reportController');

const router = express.Router();

router.get('/shows/:id/report', validate({ params: idParams }), c.get);

module.exports = router;
