// Test environment must be set before any app module reads config/env.js.
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-that-is-long-enough-for-validation';
process.env.MONGODB_URI = process.env.MONGO_TEST_URI;

const os = require('node:os');
const mongoose = require('mongoose');
const request = require('supertest');
const { createApp } = require('../src/app');
const { connectDB } = require('../src/config/db');
const { User, Item, Recipe, Lot, Movement, Counter } = require('../src/models');
const lotService = require('../src/services/lotService');

const app = createApp();
const api = () => request(app);

/** Connects to a fresh database named after the test file. */
async function setupDb(name) {
  const url = new URL(process.env.MONGO_TEST_URI);
  url.pathname = `/test-${name}-${Date.now()}`;
  // MongoDB driver 7 loads the `os` module with a dynamic import(), which Jest's VM
  // sandbox rejects. The driver then sends an empty handshake and the server refuses the
  // connection ("Missing required sub-document 'driver'"). Passing `os` in directly avoids it.
  await connectDB(url.toString(), { runtimeAdapters: { os } });
}

async function teardownDb() {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
}

async function clearDb() {
  // Raw collection calls: the Movement model refuses deletes on purpose.
  for (const model of [User, Item, Recipe, Lot, Movement, Counter]) {
    await model.collection.deleteMany({});
  }
}

const PASSWORD = 'Password@123';

async function createUser(overrides = {}) {
  const role = overrides.role || 'operator';
  return User.create({
    name: `Test ${role}`,
    email: `${role}-${new mongoose.Types.ObjectId()}@test.local`,
    passwordHash: await User.hashPassword(PASSWORD),
    role,
    ...overrides,
  });
}

/** Creates a user and returns it with a ready-to-use Authorization header value. */
async function loginAs(role) {
  const user = await createUser({ role });
  const res = await api().post('/api/auth/login').send({ email: user.email, password: PASSWORD });
  return { user, auth: `Bearer ${res.body.data.token}` };
}

/**
 * The fixture used by the production and trace tests:
 *   raw STEEL (kg), raw PAINT (ltr) → semi PANEL (2 kg steel + 0.5 ltr paint per panel)
 *   semi PANEL → finished BOX (3 panels per box)
 */
async function createCatalog() {
  const [steel, paint, panel, box] = await Item.create([
    { code: 'STEEL', name: 'Steel', type: 'raw', unit: 'kg' },
    { code: 'PAINT', name: 'Paint', type: 'raw', unit: 'ltr' },
    { code: 'PANEL', name: 'Panel', type: 'semi', unit: 'pcs' },
    { code: 'BOX', name: 'Box', type: 'finished', unit: 'pcs' },
  ]);
  await Recipe.create([
    {
      outputItem: panel._id,
      inputs: [
        { item: steel._id, qtyPerUnit: 2 },
        { item: paint._id, qtyPerUnit: 0.5 },
      ],
    },
    { outputItem: box._id, inputs: [{ item: panel._id, qtyPerUnit: 3 }] },
  ]);
  return { steel, paint, panel, box };
}

function receive(item, quantity, user) {
  return lotService.receiveLot({ itemId: item.id, quantity, supplier: 'Test Supplier' }, user);
}

let requestCounter = 0;
function newRequestId() {
  requestCounter += 1;
  return `test-request-${Date.now()}-${requestCounter}`;
}

module.exports = {
  api,
  setupDb,
  teardownDb,
  clearDb,
  createUser,
  loginAs,
  createCatalog,
  receive,
  newRequestId,
  PASSWORD,
};
