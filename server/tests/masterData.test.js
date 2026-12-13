const { api, setupDb, teardownDb, clearDb, loginAs } = require('./helpers');
const { Item } = require('../src/models');

beforeAll(() => setupDb('master'));
afterAll(teardownDb);
afterEach(clearDb);

describe('role checks', () => {
  it('an operator cannot create items', async () => {
    const { auth } = await loginAs('operator');
    const res = await api()
      .post('/api/items')
      .set('Authorization', auth)
      .send({ code: 'X1', name: 'Thing', type: 'raw', unit: 'kg' });
    expect(res.status).toBe(403);
  });

  it('an operator cannot create or list users', async () => {
    const { auth } = await loginAs('operator');
    const create = await api()
      .post('/api/users')
      .set('Authorization', auth)
      .send({ name: 'New Person', email: 'new@test.local', password: 'Password@123' });
    const list = await api().get('/api/users').set('Authorization', auth);
    expect(create.status).toBe(403);
    expect(list.status).toBe(403);
  });

  it('an operator can read items', async () => {
    const { auth } = await loginAs('operator');
    const res = await api().get('/api/items').set('Authorization', auth);
    expect(res.status).toBe(200);
  });
});

describe('users (admin)', () => {
  it('creates an operator and never returns the hash', async () => {
    const { auth } = await loginAs('admin');
    const res = await api()
      .post('/api/users')
      .set('Authorization', auth)
      .send({ name: 'Line Operator', email: 'Line.Op@Test.local', password: 'Password@123' });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({
      email: 'line.op@test.local',
      role: 'operator',
      isActive: true,
    });
    expect(res.body.data.passwordHash).toBeUndefined();
  });

  it('rejects a duplicate email with 409', async () => {
    const { auth, user } = await loginAs('admin');
    const res = await api()
      .post('/api/users')
      .set('Authorization', auth)
      .send({ name: 'Copy', email: user.email, password: 'Password@123' });
    expect(res.status).toBe(409);
  });

  it('deactivates a user, but not yourself', async () => {
    const { auth, user: admin } = await loginAs('admin');
    const { user: operator } = await loginAs('operator');

    const ok = await api()
      .patch(`/api/users/${operator.id}`)
      .set('Authorization', auth)
      .send({ isActive: false });
    const self = await api()
      .patch(`/api/users/${admin.id}`)
      .set('Authorization', auth)
      .send({ isActive: false });

    expect(ok.status).toBe(200);
    expect(ok.body.data.isActive).toBe(false);
    expect(self.status).toBe(400);
  });

  it('rejects a bad id with 400', async () => {
    const { auth } = await loginAs('admin');
    const res = await api()
      .patch('/api/users/not-an-id')
      .set('Authorization', auth)
      .send({ isActive: false });
    expect(res.status).toBe(400);
    expect(res.body.errors[0].field).toBe('id');
  });
});

describe('items (admin)', () => {
  it('creates an item with an uppercased code', async () => {
    const { auth } = await loginAs('admin');
    const res = await api()
      .post('/api/items')
      .set('Authorization', auth)
      .send({ code: 'steel-01', name: 'Steel', type: 'raw', unit: 'kg' });
    expect(res.status).toBe(201);
    expect(res.body.data.code).toBe('STEEL-01');
  });

  it('rejects a duplicate code with 409', async () => {
    const { auth } = await loginAs('admin');
    const body = { code: 'DUP', name: 'Dup', type: 'raw', unit: 'kg' };
    await api().post('/api/items').set('Authorization', auth).send(body);
    const res = await api().post('/api/items').set('Authorization', auth).send(body);
    expect(res.status).toBe(409);
  });

  it('does not allow changing the type of an item', async () => {
    const { auth } = await loginAs('admin');
    const item = await Item.create({ code: 'A1', name: 'A', type: 'raw', unit: 'kg' });
    const res = await api()
      .patch(`/api/items/${item.id}`)
      .set('Authorization', auth)
      .send({ type: 'semi' });
    expect(res.status).toBe(400);
  });

  it('filters by type', async () => {
    const { auth } = await loginAs('admin');
    await Item.create([
      { code: 'R1', name: 'Raw', type: 'raw', unit: 'kg' },
      { code: 'S1', name: 'Semi', type: 'semi', unit: 'pcs' },
    ]);
    const res = await api().get('/api/items?type=semi').set('Authorization', auth);
    expect(res.body.data.map((i) => i.code)).toEqual(['S1']);
  });
});

describe('recipes (admin)', () => {
  async function items() {
    const [raw, semi, finished] = await Item.create([
      { code: 'RAW1', name: 'Raw', type: 'raw', unit: 'kg' },
      { code: 'SEMI1', name: 'Semi', type: 'semi', unit: 'pcs' },
      { code: 'FIN1', name: 'Finished', type: 'finished', unit: 'pcs' },
    ]);
    return { raw, semi, finished };
  }

  it('creates a recipe whose inputs are one stage earlier', async () => {
    const { auth } = await loginAs('admin');
    const { raw, semi } = await items();
    const res = await api()
      .post('/api/recipes')
      .set('Authorization', auth)
      .send({ outputItem: semi.id, inputs: [{ item: raw.id, qtyPerUnit: 1.5 }] });
    expect(res.status).toBe(201);
    expect(res.body.data.inputs[0].item.code).toBe('RAW1');
  });

  it('rejects raw input for a finished item (wrong stage)', async () => {
    const { auth } = await loginAs('admin');
    const { raw, finished } = await items();
    const res = await api()
      .post('/api/recipes')
      .set('Authorization', auth)
      .send({ outputItem: finished.id, inputs: [{ item: raw.id, qtyPerUnit: 1 }] });
    expect(res.status).toBe(400);
    expect(res.body.errors[0].field).toBe('inputs.0.item');
  });

  it('rejects a recipe for a raw item', async () => {
    const { auth } = await loginAs('admin');
    const { raw } = await items();
    const res = await api()
      .post('/api/recipes')
      .set('Authorization', auth)
      .send({ outputItem: raw.id, inputs: [{ item: raw.id, qtyPerUnit: 1 }] });
    expect(res.status).toBe(400);
  });

  it('rejects zero or negative quantities and duplicate inputs', async () => {
    const { auth } = await loginAs('admin');
    const { raw, semi } = await items();
    const zero = await api()
      .post('/api/recipes')
      .set('Authorization', auth)
      .send({ outputItem: semi.id, inputs: [{ item: raw.id, qtyPerUnit: 0 }] });
    const dup = await api()
      .post('/api/recipes')
      .set('Authorization', auth)
      .send({
        outputItem: semi.id,
        inputs: [
          { item: raw.id, qtyPerUnit: 1 },
          { item: raw.id, qtyPerUnit: 2 },
        ],
      });
    expect(zero.status).toBe(400);
    expect(dup.status).toBe(400);
  });

  it('allows only one recipe per output item', async () => {
    const { auth } = await loginAs('admin');
    const { raw, semi } = await items();
    const body = { outputItem: semi.id, inputs: [{ item: raw.id, qtyPerUnit: 1 }] };
    await api().post('/api/recipes').set('Authorization', auth).send(body);
    const res = await api().post('/api/recipes').set('Authorization', auth).send(body);
    expect(res.status).toBe(409);
  });
});
