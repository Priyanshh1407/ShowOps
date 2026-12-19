const express = require('express');
const validate = require('../middleware/validate');
const { idParams } = require('../validators/common');
const v = require('../validators/equipment');
const c = require('../controllers/equipmentController');

const router = express.Router();

router.post(
  '/shows/:id/equipment',
  validate({ params: idParams, body: v.createEquipment }),
  c.create,
);
router.get(
  '/shows/:id/equipment',
  validate({ params: idParams, query: v.listEquipmentQuery }),
  c.list,
);
router.patch('/equipment/:id', validate({ params: idParams, body: v.updateEquipment }), c.update);
router.delete('/equipment/:id', validate({ params: idParams }), c.remove);

module.exports = router;
