const { z } = require('zod');
const { objectId } = require('./common');

const EQUIPMENT_TYPES = [
  'power',
  'dimmer',
  'fixture',
  'console',
  'dmx',
  'led_processor',
  'led_wall',
  'audio',
];
const DEPARTMENTS = ['lighting', 'sound', 'video', 'power'];

const fields = {
  code: z.string().trim().min(1).max(40),
  name: z.string().trim().min(1).max(120),
  type: z.enum(EQUIPMENT_TYPES),
  department: z.enum(DEPARTMENTS),
  feeds: z.array(objectId).max(200),
  backup: objectId.nullable(), // null clears the backup
};

const createEquipment = z.object({
  ...fields,
  feeds: fields.feeds.default([]),
  backup: fields.backup.default(null),
});

// status is not editable here: only the incident lifecycle changes it.
const updateEquipment = z
  .object(fields)
  .partial()
  .refine((body) => Object.keys(body).length > 0, 'Send at least one field to update');

const listEquipmentQuery = z.object({
  type: z.enum(EQUIPMENT_TYPES).optional(),
  department: z.enum(DEPARTMENTS).optional(),
});

module.exports = { createEquipment, updateEquipment, listEquipmentQuery, EQUIPMENT_TYPES };
