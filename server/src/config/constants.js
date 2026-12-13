// Shared enums so models, validators and services agree on the same values.

const ROLES = ['admin', 'operator'];
const ITEM_TYPES = ['raw', 'semi', 'finished'];
const UNITS = ['kg', 'pcs', 'ltr', 'm'];
const LOT_STATUSES = ['active', 'consumed', 'blocked'];
const MOVEMENT_ACTIONS = ['received', 'produced', 'consumed', 'blocked', 'unblocked'];

// Which stage feeds which: a recipe's inputs must be exactly one stage earlier.
const PREVIOUS_STAGE = { semi: 'raw', finished: 'semi' };

// Prefix used in human-readable lot codes, e.g. RAW-20261211-0001.
const LOT_CODE_PREFIX = { raw: 'RAW', semi: 'SEMI', finished: 'FIN' };

module.exports = {
  ROLES,
  ITEM_TYPES,
  UNITS,
  LOT_STATUSES,
  MOVEMENT_ACTIONS,
  PREVIOUS_STAGE,
  LOT_CODE_PREFIX,
};
