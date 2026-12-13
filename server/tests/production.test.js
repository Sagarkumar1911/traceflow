const { Item, Lot, Movement } = require('../src/models');
const {
  api,
  setupDb,
  teardownDb,
  clearDb,
  loginAs,
  createCatalog,
  receive,
  newRequestId,
} = require('./helpers');
const { Lot, Movement } = require('../src/models');
const { allocateFifo } = require('../src/services/productionService');
const reconciliationService = require('../src/services/reconciliationService');

beforeAll(() => setupDb('production'));
afterAll(teardownDb);
afterEach(clearDb);

// Fixture: STEEL lots of 10 kg (older) and 30 kg, PAINT lot of 10 ltr.
// One PANEL needs 2 kg steel + 0.5 ltr paint.
async function setup() {
  const { auth, user } = await loginAs('operator');
  const catalog = await createCatalog();
  const steelOld = await receive(catalog.steel, 10, user);
  const steelNew = await receive(catalog.steel, 30, user);
  const paint = await receive(catalog.paint, 10, user);
  return { auth, user, ...catalog, lots: { steelOld, steelNew, paint } };
}

function produce(auth, body) {
  return api().post('/api/production').set('Authorization', auth).send(body);
}

async function remaining(lot) {
  const fresh = await Lot.findById(lot._id);
  return { qty: fresh.remainingQty, status: fresh.status };
}

describe('allocateFifo (unit)', () => {
  const lots = [
    { _id: 'a', lotCode: 'A', remainingQty: 5 },
    { _id: 'b', lotCode: 'B', remainingQty: 10 },
  ];

  it('splits a requirement across lots, oldest first', () => {
    const { allocations, missing } = allocateFifo(lots, 8);
    expect(allocations.map((a) => [a.lotCode, a.qtyUsed])).toEqual([
      ['A', 5],
      ['B', 3],
    ]);
    expect(missing).toBe(0);
  });

  it('reports what is missing', () => {
    const { available, missing } = allocateFifo(lots, 20);
    expect(available).toBe(15);
    expect(missing).toBe(5);
  });

  it('avoids floating-point drift', () => {
    const { allocations } = allocateFifo([{ _id: 'a', lotCode: 'A', remainingQty: 0.3 }], 0.1 * 3);
    expect(allocations[0].qtyUsed).toBe(0.3);
  });
});

describe('POST /api/production/preview', () => {
  it('shows the FIFO plan and writes nothing', async () => {
    const { auth, panel, lots } = await setup();
    const movementsBefore = await Movement.countDocuments();

    const res = await api()
      .post('/api/production/preview')
      .set('Authorization', auth)
      .send({ outputItemId: panel.id, quantity: 8 });

    expect(res.status).toBe(200);
    const plan = res.body.data;
    expect(plan.canProduce).toBe(true);
    const steel = plan.requirements.find((r) => r.item.code === 'STEEL');
    expect(steel.required).toBe(16);
    expect(steel.allocations.map((a) => [a.lotCode, a.qtyUsed])).toEqual([
      [lots.steelOld.lotCode, 10],
      [lots.steelNew.lotCode, 6],
    ]);
    expect(await Movement.countDocuments()).toBe(movementsBefore);
    expect((await remaining(lots.steelOld)).qty).toBe(10);
  });

  it('names the item and missing amount when stock is short', async () => {
    const { auth, panel } = await setup();
    const res = await api()
      .post('/api/production/preview')
      .set('Authorization', auth)
      .send({ outputItemId: panel.id, quantity: 30 }); // needs 60 kg steel, 15 ltr paint

    expect(res.body.data.canProduce).toBe(false);
    const short = Object.fromEntries(res.body.data.shortages.map((s) => [s.item.code, s.missing]));
    expect(short).toEqual({ STEEL: 20, PAINT: 5 });
  });
});

describe('POST /api/production', () => {
  it('deducts input stock FIFO and creates a lot linked to its parents', async () => {
    const { auth, panel, lots } = await setup();

    const res = await produce(auth, {
      outputItemId: panel.id,
      quantity: 8,
      requestId: newRequestId(),
    });

    expect(res.status).toBe(201);
    const lot = res.body.data.lot;
    expect(lot.lotCode).toMatch(/^SEMI-\d{8}-0001$/);
    expect(lot).toMatchObject({ type: 'semi', quantity: 8, remainingQty: 8, status: 'active' });
    expect(lot.parents.map((p) => [p.lot.lotCode, p.qtyUsed])).toEqual([
      [lots.steelOld.lotCode, 10],
      [lots.steelNew.lotCode, 6],
      [lots.paint.lotCode, 4],
    ]);

    expect(await remaining(lots.steelOld)).toEqual({ qty: 0, status: 'consumed' });
    expect(await remaining(lots.steelNew)).toEqual({ qty: 24, status: 'active' });
    expect(await remaining(lots.paint)).toEqual({ qty: 6, status: 'active' });

    const actions = (await Movement.find({ action: { $in: ['consumed', 'produced'] } })).map(
      (m) => m.action,
    );
    expect(actions.sort()).toEqual(['consumed', 'consumed', 'consumed', 'produced']);
    expect((await reconciliationService.check()).pass).toBe(true);
  });

  it('produces a finished item from semi-finished lots', async () => {
    const { auth, panel, box } = await setup();
    await produce(auth, { outputItemId: panel.id, quantity: 6, requestId: newRequestId() });

    const res = await produce(auth, {
      outputItemId: box.id,
      quantity: 2,
      requestId: newRequestId(),
    });

    expect(res.status).toBe(201);
    expect(res.body.data.lot.lotCode).toMatch(/^FIN-/);
    expect(res.body.data.lot.parents[0].qtyUsed).toBe(6);
  });

  it('rejects insufficient stock with 409 and changes nothing', async () => {
    const { auth, panel, lots } = await setup();

    const res = await produce(auth, {
      outputItemId: panel.id,
      quantity: 30,
      requestId: newRequestId(),
    });

    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/STEEL is short by 20 kg/);
    expect(res.body.errors).toHaveLength(2);
    expect((await remaining(lots.steelOld)).qty).toBe(10);
    expect(await Lot.countDocuments({ type: 'semi' })).toBe(0);
  });

  it('skips blocked lots', async () => {
    const { auth, panel, lots } = await setup();
    await Lot.updateOne({ _id: lots.steelOld._id }, { status: 'blocked' });

    const res = await produce(auth, {
      outputItemId: panel.id,
      quantity: 8,
      requestId: newRequestId(),
    });

    expect(res.status).toBe(201);
    expect(res.body.data.lot.parents[0]).toMatchObject({ qtyUsed: 16 });
    expect(res.body.data.lot.parents[0].lot.lotCode).toBe(lots.steelNew.lotCode);
    expect(await remaining(lots.steelOld)).toEqual({ qty: 10, status: 'blocked' });
  });

  it('rejects production when the only stock is blocked', async () => {
    const { auth, panel, lots } = await setup();
    await Lot.updateMany(
      { _id: { $in: [lots.steelOld._id, lots.steelNew._id] } },
      { status: 'blocked' },
    );

    const res = await produce(auth, {
      outputItemId: panel.id,
      quantity: 1,
      requestId: newRequestId(),
    });
    expect(res.status).toBe(409);
  });

  it('uses exactly qtyPerUnit × quantity of each input', async () => {
    const { auth, panel } = await setup();
    const res = await produce(auth, {
      outputItemId: panel.id,
      quantity: 3,
      requestId: newRequestId(),
    });

    const usedByItem = {};
    for (const m of await Movement.find({ action: 'consumed' }).populate('item')) {
      usedByItem[m.item.code] = (usedByItem[m.item.code] || 0) + m.qty;
    }
    expect(res.status).toBe(201);
    expect(usedByItem).toEqual({ STEEL: 6, PAINT: 1.5 });
  });

    it('refuses to produce an item that has no recipe', async () => {
    const { auth } = await setup();
    const widget = await Item.create({ code: 'WIDGET', name: 'Widget', type: 'semi', unit: 'pcs' });

    const res = await produce(auth, {
      outputItemId: widget.id,
      quantity: 1,
      requestId: newRequestId(),
    });

    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(res.status).toBeLessThan(500);
    expect(await Lot.countDocuments({ type: 'semi' })).toBe(0);
  });

  it('refuses to produce an inactive item', async () => {
    const { auth, panel } = await setup();
    await Item.updateOne({ _id: panel._id }, { isActive: false });

    const res = await produce(auth, {
      outputItemId: panel.id,
      quantity: 1,
      requestId: newRequestId(),
    });

    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(res.status).toBeLessThan(500);
    expect(await Lot.countDocuments({ type: 'semi' })).toBe(0);
  });

  it('recalculates stock on commit instead of trusting an earlier preview', async () => {
    const { auth, panel, lots } = await setup();

    // 15 panels need 30 kg steel and 7.5 ltr paint, which exist right now.
    const preview = await api()
      .post('/api/production/preview')
      .set('Authorization', auth)
      .send({ outputItemId: panel.id, quantity: 15 });
    expect(preview.body.data.canProduce).toBe(true);

    // Before the preview is confirmed, another run uses 10 panels (20 kg steel).
    await produce(auth, { outputItemId: panel.id, quantity: 10, requestId: newRequestId() });

    const res = await produce(auth, {
      outputItemId: panel.id,
      quantity: 15,
      requestId: newRequestId(),
    });

    expect(res.status).toBe(409);
    expect(await Lot.countDocuments({ type: 'semi' })).toBe(1);
    const steelLeft = (await remaining(lots.steelOld)).qty + (await remaining(lots.steelNew)).qty;
    expect(steelLeft).toBe(20);
  });

  it('uses stock up to exactly zero across several lots', async () => {
    // 20 panels need 40 kg steel (10 + 30) and 10 ltr paint: everything is used up.
    const { auth, panel, lots } = await setup();

    const res = await produce(auth, {
      outputItemId: panel.id,
      quantity: 20,
      requestId: newRequestId(),
    });

    expect(res.status).toBe(201);
    expect(await remaining(lots.steelOld)).toEqual({ qty: 0, status: 'consumed' });
    expect(await remaining(lots.steelNew)).toEqual({ qty: 0, status: 'consumed' });
    expect(await remaining(lots.paint)).toEqual({ qty: 0, status: 'consumed' });
    expect((await reconciliationService.check()).pass).toBe(true);
  });

  it('validates the body', async () => {
    const { auth, panel } = await setup();
    const res = await produce(auth, { outputItemId: panel.id, quantity: 0 });
    expect(res.status).toBe(400);
    expect(res.body.errors.map((e) => e.field)).toEqual(
      expect.arrayContaining(['quantity', 'requestId']),
    );
  });

  it('does not produce twice for the same requestId (double click or retry)', async () => {
    const { auth, panel, lots } = await setup();
    const body = { outputItemId: panel.id, quantity: 2, requestId: newRequestId() };

    const first = await produce(auth, body);
    const second = await produce(auth, body);

    expect(first.status).toBe(201);
    expect(second.status).toBe(200);
    expect(second.body.data.replayed).toBe(true);
    expect(second.body.data.lot._id).toBe(first.body.data.lot._id);
    expect((await remaining(lots.steelOld)).qty).toBe(6);
  });
    it('rejects a reused requestId when the quantity is different', async () => {
    const { auth, panel, lots } = await setup();
    const requestId = newRequestId();

    const first = await produce(auth, { outputItemId: panel.id, quantity: 2, requestId });
    const second = await produce(auth, { outputItemId: panel.id, quantity: 5, requestId });

    expect(first.status).toBe(201);
    expect(second.status).toBe(409);
    expect(second.body.message).toMatch(/requestId/i);
    expect(await Lot.countDocuments({ type: 'semi' })).toBe(1);
    expect((await remaining(lots.steelOld)).qty).toBe(6); // only the first request took stock
  });

  it('rejects a reused requestId when the item is different', async () => {
    const { auth, panel, box } = await setup();
    const requestId = newRequestId();

    const first = await produce(auth, { outputItemId: panel.id, quantity: 3, requestId });
    const second = await produce(auth, { outputItemId: box.id, quantity: 1, requestId });

    expect(first.status).toBe(201);
    expect(second.status).toBe(409);
    expect(second.body.message).toMatch(/requestId/i);
    expect(await Lot.countDocuments({ type: 'finished' })).toBe(0);
  });

  it('rejects a reused requestId when it comes from a different user', async () => {
    const { auth, panel } = await setup();
    const { auth: otherAuth } = await loginAs('operator');
    const requestId = newRequestId();
    const body = { outputItemId: panel.id, quantity: 2, requestId };

    const first = await produce(auth, body);
    const second = await produce(otherAuth, body);

    expect(first.status).toBe(201);
    expect(second.status).toBe(409);
    expect(second.body.message).toMatch(/requestId/i);
    expect(await Lot.countDocuments({ type: 'semi' })).toBe(1);
  });

  it('does not produce twice when the same requestId arrives at the same moment', async () => {
    const { auth, panel } = await setup();
    const body = { outputItemId: panel.id, quantity: 2, requestId: newRequestId() };

    const results = await Promise.all([produce(auth, body), produce(auth, body)]);

    expect(results.map((r) => r.status).sort()).toEqual([200, 201]);
    expect(await Lot.countDocuments({ type: 'semi' })).toBe(1);
    expect((await reconciliationService.check()).pass).toBe(true);
  });

  it('two simultaneous requests cannot overdraw the same stock', async () => {
    // 40 kg steel in total; each request needs 12 panels × 2 kg = 24 kg. Only one can win.
    // Extra paint so that steel is the only limit.
    const { auth, user, panel, paint, lots } = await setup();
    await receive(paint, 20, user);

    const send = () =>
      produce(auth, { outputItemId: panel.id, quantity: 12, requestId: newRequestId() });
    const results = await Promise.all([send(), send()]);

    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    const steelLeft = (await remaining(lots.steelOld)).qty + (await remaining(lots.steelNew)).qty;
    expect(steelLeft).toBe(16);
    expect((await reconciliationService.check()).pass).toBe(true);
  });
});
