const mongoose = require('mongoose');
const { api, setupDb, teardownDb, clearDb, loginAs, createCatalog, receive } = require('./helpers');
const { Movement } = require('../src/models');

beforeAll(() => setupDb('lots'));
afterAll(teardownDb);
afterEach(clearDb);

const LOT_CODE = /^RAW-\d{8}-\d{4}$/;

describe('POST /api/lots/receive', () => {
  it('creates a raw lot with a generated code and a received movement', async () => {
    const { auth } = await loginAs('operator');
    const { steel } = await createCatalog();

    const res = await api()
      .post('/api/lots/receive')
      .set('Authorization', auth)
      .send({ itemId: steel.id, quantity: 125.5, supplier: 'Test Supplier' });

    expect(res.status).toBe(201);
    const lot = res.body.data;
    expect(lot.lotCode).toMatch(LOT_CODE);
    expect(lot).toMatchObject({
      type: 'raw',
      quantity: 125.5,
      remainingQty: 125.5,
      status: 'active',
    });
    expect(lot.item.code).toBe('STEEL');

    const movements = await Movement.find({ lot: lot._id });
    expect(movements).toHaveLength(1);
    expect(movements[0]).toMatchObject({ action: 'received', qty: 125.5 });
  });

  it('numbers lot codes one after another, even when created at the same time', async () => {
    const { auth } = await loginAs('operator');
    const { steel } = await createCatalog();
    const send = () =>
      api()
        .post('/api/lots/receive')
        .set('Authorization', auth)
        .send({ itemId: steel.id, quantity: 1, supplier: 'Test Supplier' });

    const results = await Promise.all([send(), send(), send(), send(), send()]);

    const codes = results.map((r) => r.body.data.lotCode);
    expect(new Set(codes).size).toBe(5);
    const numbers = codes.map((c) => Number(c.split('-')[2])).sort((a, b) => a - b);
    expect(numbers).toEqual([1, 2, 3, 4, 5]);
  });

  it('rejects a negative quantity', async () => {
    const { auth } = await loginAs('operator');
    const { steel } = await createCatalog();
    const res = await api()
      .post('/api/lots/receive')
      .set('Authorization', auth)
      .send({ itemId: steel.id, quantity: -5, supplier: 'Test Supplier' });
    expect(res.status).toBe(400);
    expect(res.body.errors[0].field).toBe('quantity');
  });

  it('rejects an unknown item with 404', async () => {
    const { auth } = await loginAs('operator');
    const res = await api()
      .post('/api/lots/receive')
      .set('Authorization', auth)
      .send({
        itemId: new mongoose.Types.ObjectId().toString(),
        quantity: 5,
        supplier: 'Test Supplier',
      });
    expect(res.status).toBe(404);
  });

  it('rejects receiving a semi-finished item', async () => {
    const { auth } = await loginAs('operator');
    const { panel } = await createCatalog();
    const res = await api()
      .post('/api/lots/receive')
      .set('Authorization', auth)
      .send({ itemId: panel.id, quantity: 5, supplier: 'Test Supplier' });
    expect(res.status).toBe(400);
  });

  it('requires a login', async () => {
    const res = await api().post('/api/lots/receive').send({});
    expect(res.status).toBe(401);
  });
});

describe('reading lots', () => {
  it('lists with filters, search and pagination', async () => {
    const { auth, user } = await loginAs('operator');
    const { steel, paint } = await createCatalog();
    await receive(steel, 10, user);
    await receive(steel, 20, user);
    const paintLot = await receive(paint, 5, user);

    const page1 = await api().get('/api/lots?limit=2&page=1').set('Authorization', auth);
    expect(page1.body.data).toMatchObject({ total: 3, totalPages: 2, page: 1 });
    expect(page1.body.data.lots).toHaveLength(2);

    const byItem = await api().get(`/api/lots?item=${steel.id}`).set('Authorization', auth);
    expect(byItem.body.data.total).toBe(2);

    const bySearch = await api()
      .get(`/api/lots?search=${paintLot.lotCode}`)
      .set('Authorization', auth);
    expect(bySearch.body.data.lots.map((l) => l.lotCode)).toEqual([paintLot.lotCode]);
  });

  it('looks a lot up by its code with its movement history', async () => {
    const { auth, user } = await loginAs('operator');
    const { steel } = await createCatalog();
    const lot = await receive(steel, 10, user);

    const res = await api()
      .get(`/api/lots/code/${lot.lotCode.toLowerCase()}`)
      .set('Authorization', auth);

    expect(res.status).toBe(200);
    expect(res.body.data.lot.lotCode).toBe(lot.lotCode);
    expect(res.body.data.movements.map((m) => m.action)).toEqual(['received']);
  });

  it('returns 400 for a malformed code and 404 for an unknown one', async () => {
    const { auth } = await loginAs('operator');
    const bad = await api().get('/api/lots/code/hello').set('Authorization', auth);
    const missing = await api().get('/api/lots/code/RAW-20000101-9999').set('Authorization', auth);
    expect(bad.status).toBe(400);
    expect(missing.status).toBe(404);
  });

  it('returns a QR code that encodes only the lot code', async () => {
    const { auth, user } = await loginAs('operator');
    const { steel } = await createCatalog();
    const lot = await receive(steel, 10, user);

    const res = await api().get(`/api/lots/${lot.id}/qr`).set('Authorization', auth);

    expect(res.status).toBe(200);
    expect(res.body.data.lotCode).toBe(lot.lotCode);
    expect(res.body.data.dataUrl).toMatch(/^data:image\/png;base64,/);
  });
});

describe('blocking', () => {
  it('only an admin can block, and a lot cannot be blocked twice', async () => {
    const { auth: operatorAuth, user } = await loginAs('operator');
    const { auth: adminAuth } = await loginAs('admin');
    const { steel } = await createCatalog();
    const lot = await receive(steel, 10, user);

    const byOperator = await api()
      .patch(`/api/lots/${lot.id}/block`)
      .set('Authorization', operatorAuth)
      .send({});
    const first = await api()
      .patch(`/api/lots/${lot.id}/block`)
      .set('Authorization', adminAuth)
      .send({ reason: 'Rust found' });
    const second = await api()
      .patch(`/api/lots/${lot.id}/block`)
      .set('Authorization', adminAuth)
      .send({});
    const unblock = await api()
      .patch(`/api/lots/${lot.id}/unblock`)
      .set('Authorization', adminAuth)
      .send({});

    expect(byOperator.status).toBe(403);
    expect(first.status).toBe(200);
    expect(first.body.data.lot.status).toBe('blocked');
    expect(second.status).toBe(409);
    expect(unblock.body.data.status).toBe('active');

    const actions = (await Movement.find({ lot: lot._id }).sort({ createdAt: 1 })).map(
      (m) => m.action,
    );
    expect(actions).toEqual(['received', 'blocked', 'unblocked']);
  });
});

describe('movements are append-only', () => {
  it('refuses updates and deletes through the model', async () => {
    const { user } = await loginAs('operator');
    const { steel } = await createCatalog();
    await receive(steel, 10, user);

    await expect(Movement.updateMany({}, { qty: 0 })).rejects.toThrow(/append-only/);
    await expect(Movement.deleteMany({})).rejects.toThrow(/append-only/);
  });
});
