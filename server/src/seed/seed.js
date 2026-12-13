/**
 * Creates a complete demo so the whole flow can be tried in two minutes:
 * an admin, an operator, raw/semi/finished items, their recipes (BOMs), raw stock,
 * and a few production runs so the trace already has data.
 *
 * Run: npm run seed            (only seeds an empty database)
 *      npm run seed -- --reset (wipes TraceFlow's collections first)
 *
 * All names and suppliers are invented demo data.
 */
const mongoose = require('mongoose');
const { User, Item, Recipe, Lot, Movement, Counter } = require('../models');
const lotService = require('../services/lotService');
const productionService = require('../services/productionService');

const DEMO_USERS = [
  { name: 'Demo Admin', email: 'admin@traceflow.local', password: 'Admin@12345', role: 'admin' },
  {
    name: 'Demo Operator',
    email: 'operator@traceflow.local',
    password: 'Operator@12345',
    role: 'operator',
  },
];

const DEMO_ITEMS = [
  { code: 'STEEL-SHEET', name: 'Steel Sheet', type: 'raw', unit: 'kg' },
  { code: 'PAINT-GREY', name: 'Grey Paint', type: 'raw', unit: 'ltr' },
  { code: 'SCREW-M6', name: 'M6 Screw', type: 'raw', unit: 'pcs' },
  { code: 'CUT-PANEL', name: 'Cut Panel', type: 'semi', unit: 'pcs' },
  { code: 'HW-KIT', name: 'Hardware Kit', type: 'semi', unit: 'pcs' },
  { code: 'CABINET', name: 'Steel Cabinet', type: 'finished', unit: 'pcs' },
];

// output code -> [input code, qty per one output unit]
const DEMO_RECIPES = {
  'CUT-PANEL': [
    ['STEEL-SHEET', 2.5],
    ['PAINT-GREY', 0.2],
  ],
  'HW-KIT': [['SCREW-M6', 12]],
  CABINET: [
    ['CUT-PANEL', 4],
    ['HW-KIT', 1],
  ],
};

const DEMO_RECEIPTS = [
  ['STEEL-SHEET', 60, 'Demo Metals Supplier'],
  ['STEEL-SHEET', 150, 'Demo Metals Supplier'],
  ['PAINT-GREY', 20, 'Demo Paint Supplier'],
  ['SCREW-M6', 500, 'Demo Fastener Supplier'],
];

const DEMO_PRODUCTION = [
  ['CUT-PANEL', 30], // uses all of the first steel lot and part of the second (FIFO split)
  ['HW-KIT', 10],
  ['CABINET', 3],
];

async function clearCollections() {
  // Raw collection calls on purpose: the Movement model refuses deletes (append-only).
  for (const model of [User, Item, Recipe, Lot, Movement, Counter]) {
    await model.collection.deleteMany({});
  }
}

async function seedDemo({ reset = false, log = console.log } = {}) {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Refusing to seed demo data when NODE_ENV=production');
  }
  if (reset) {
    await clearCollections();
  } else if ((await User.countDocuments()) > 0) {
    log('Database already has users. Run with --reset to wipe and reseed.');
    return;
  }

  const users = {};
  for (const { password, ...data } of DEMO_USERS) {
    users[data.role] = await User.create({
      ...data,
      passwordHash: await User.hashPassword(password),
    });
  }

  const items = {};
  for (const data of DEMO_ITEMS) items[data.code] = await Item.create(data);

  for (const [outputCode, inputs] of Object.entries(DEMO_RECIPES)) {
    await Recipe.create({
      outputItem: items[outputCode]._id,
      inputs: inputs.map(([code, qtyPerUnit]) => ({ item: items[code]._id, qtyPerUnit })),
    });
  }

  // Stock goes through the real services, so movements and lot codes are consistent.
  for (const [code, quantity, supplier] of DEMO_RECEIPTS) {
    await lotService.receiveLot({ itemId: items[code].id, quantity, supplier }, users.operator);
  }
  for (const [code, quantity] of DEMO_PRODUCTION) {
    await productionService.produce(
      { outputItemId: items[code].id, quantity, requestId: `seed-${code}-${Date.now()}` },
      users.operator,
    );
  }

  log('Demo data created. Log in with:');
  for (const u of DEMO_USERS) log(`  ${u.role.padEnd(8)} ${u.email} / ${u.password}`);
}

// Run directly: connect using MONGODB_URI from .env, seed, disconnect.
if (require.main === module) {
  const env = require('../config/env');
  const { connectDB } = require('../config/db');
  connectDB(env.MONGODB_URI)
    .then(() => seedDemo({ reset: process.argv.includes('--reset') }))
    .catch((err) => {
      console.error('Seed failed:', err.message);
      process.exitCode = 1;
    })
    .finally(() => mongoose.disconnect());
}

module.exports = { seedDemo, DEMO_USERS };
