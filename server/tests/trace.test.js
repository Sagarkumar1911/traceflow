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
const productionService = require('../src/services/productionService');
const reconciliationService = require('../src/services/reconciliationService');

beforeAll(() => setupDb('trace'));
afterAll(teardownDb);
afterEach(clearDb);

/**
 * Known data:
 *   steelA (10 kg), steelB (30 kg), paint (10 ltr)
 *   panels1 = 8 PANEL  ← steelA 10, steelB 6, paint 4
 *   panels2 = 2 PANEL  ← steelB 4, paint 1
 *   box     = 3 BOX    ← panels1 8, panels2 1
 */
async function buildChain() {
  const { auth, user } = await loginAs('admin');
  const { steel, paint, panel, box } = await createCatalog();
  const steelA = await receive(steel, 10, user);
  const steelB = await receive(steel, 30, user);
  const paintLot = await receive(paint, 10, user);
  const make = async (item, quantity) =>
    (
      await productionService.produce(
        { outputItemId: item.id, quantity, requestId: newRequestId() },
        user,
      )
    ).lot;
  const panels1 = await make(panel, 8);
  const panels2 = await make(panel, 2);
  const boxLot = await make(box, 3);
  return { auth, steelA, steelB, paintLot, panels1, panels2, boxLot };
}

// Turns a trace tree into nested [lotCode, qtyUsed, children] for easy comparison.
function shape(node) {
  return [node.lotCode, node.qtyUsed, node.children.map(shape)];
}

describe('trace', () => {
  it('backward: shows everything that went into a finished product', async () => {
    const { auth, steelA, steelB, paintLot, panels1, panels2, boxLot } = await buildChain();

    const res = await api().get(`/api/trace/${boxLot.lotCode}/backward`).set('Authorization', auth);

    expect(res.status).toBe(200);
    expect(shape(res.body.data.root)).toEqual([
      boxLot.lotCode,
      null,
      [
        [
          panels1.lotCode,
          8,
          [
            [steelA.lotCode, 10, []],
            [steelB.lotCode, 6, []],
            [paintLot.lotCode, 4, []],
          ],
        ],
        [
          panels2.lotCode,
          1,
          [
            [steelB.lotCode, 4, []],
            [paintLot.lotCode, 1, []],
          ],
        ],
      ],
    ]);
    expect(res.body.data.lotCount).toBe(6);
  });

  it('forward: shows everything made from a raw lot', async () => {
    const { auth, steelB, panels1, panels2, boxLot } = await buildChain();

    const res = await api().get(`/api/trace/${steelB.lotCode}/forward`).set('Authorization', auth);

    expect(res.status).toBe(200);
    expect(shape(res.body.data.root)).toEqual([
      steelB.lotCode,
      null,
      [
        [panels1.lotCode, 6, [[boxLot.lotCode, 8, []]]],
        [panels2.lotCode, 4, [[boxLot.lotCode, 1, []]]],
      ],
    ]);
    // The box is reached twice in the tree but listed once as affected.
    expect(res.body.data.affected.map((l) => l.lotCode).sort()).toEqual(
      [panels1.lotCode, panels2.lotCode, boxLot.lotCode].sort(),
    );
  });

  it('forward from a finished product has no descendants', async () => {
    const { auth, boxLot } = await buildChain();
    const res = await api().get(`/api/trace/${boxLot.lotCode}/forward`).set('Authorization', auth);
    expect(res.body.data.root.children).toEqual([]);
    expect(res.body.data.affected).toEqual([]);
  });

  it('blocking a raw lot reports the affected downstream lots', async () => {
    const { auth, steelB, boxLot } = await buildChain();

    const res = await api()
      .patch(`/api/lots/${steelB._id}/block`)
      .set('Authorization', auth)
      .send({ reason: 'Supplier recall' });

    expect(res.status).toBe(200);
    expect(res.body.data.affected.map((l) => l.lotCode)).toContain(boxLot.lotCode);
  });

  it('stock reconciles after a full chain', async () => {
    await buildChain();
    const result = await reconciliationService.check();
    expect(result.pass).toBe(true);
    const panel = result.items.find((r) => r.item.code === 'PANEL');
    expect(panel).toMatchObject({ produced: 10, consumed: 9, expected: 1, actual: 1 });
  });

  it('returns 404 for an unknown lot code', async () => {
    const { auth } = await loginAs('operator');
    const res = await api().get('/api/trace/RAW-20000101-0001/backward').set('Authorization', auth);
    expect(res.status).toBe(404);
  });
});

describe('dashboard and reconciliation endpoints', () => {
  it('summarises stock, lot statuses and recent movements', async () => {
    const { auth } = await buildChain();

    const res = await api().get('/api/dashboard/summary').set('Authorization', auth);

    expect(res.status).toBe(200);
    const stock = Object.fromEntries(res.body.data.stock.map((s) => [s.item.code, s.availableQty]));
    expect(stock).toEqual({ STEEL: 20, PAINT: 5, PANEL: 1, BOX: 3 });
    // steelA and panels1 are fully used; steelB, paint, panels2 and the box still have stock.
    expect(res.body.data.lots.byStatus).toEqual({ active: 4, consumed: 2, blocked: 0 });
    expect(res.body.data.recentMovements.length).toBeGreaterThan(0);
  });

  it('reconciliation is admin-only', async () => {
    const { auth } = await loginAs('operator');
    const res = await api().get('/api/reconciliation').set('Authorization', auth);
    expect(res.status).toBe(403);
  });
});
