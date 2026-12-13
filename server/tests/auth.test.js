const jwt = require('jsonwebtoken');
const { api, setupDb, teardownDb, clearDb, createUser, PASSWORD } = require('./helpers');

beforeAll(() => setupDb('auth'));
afterAll(teardownDb);
afterEach(clearDb);

describe('POST /api/auth/login', () => {
  it('returns a token and the user without the password hash', async () => {
    const user = await createUser({ role: 'admin' });

    const res = await api().post('/api/auth/login').send({ email: user.email, password: PASSWORD });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.token).toEqual(expect.any(String));
    expect(res.body.data.user).toMatchObject({ email: user.email, role: 'admin' });
    expect(res.body.data.user.passwordHash).toBeUndefined();
  });

  it('accepts the email in any letter case', async () => {
    const user = await createUser();
    const res = await api()
      .post('/api/auth/login')
      .send({ email: user.email.toUpperCase(), password: PASSWORD });
    expect(res.status).toBe(200);
  });

  it('rejects a wrong password with 401', async () => {
    const user = await createUser();
    const res = await api()
      .post('/api/auth/login')
      .send({ email: user.email, password: 'wrong-pass' });
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ success: false, message: 'Invalid email or password' });
  });

  it('gives the same answer for an unknown email', async () => {
    const res = await api()
      .post('/api/auth/login')
      .send({ email: 'nobody@test.local', password: PASSWORD });
    expect(res.status).toBe(401);
    expect(res.body.message).toBe('Invalid email or password');
  });

  it('rejects a deactivated user with 403', async () => {
    const user = await createUser({ isActive: false });
    const res = await api().post('/api/auth/login').send({ email: user.email, password: PASSWORD });
    expect(res.status).toBe(403);
  });

  it('returns field-level errors for an invalid body', async () => {
    const res = await api().post('/api/auth/login').send({ email: 'not-an-email' });
    expect(res.status).toBe(400);
    const fields = res.body.errors.map((e) => e.field);
    expect(fields).toEqual(expect.arrayContaining(['email', 'password']));
  });

  it('returns 400 for malformed JSON', async () => {
    const res = await api()
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .send('{"email": ');
    expect(res.status).toBe(400);
  });
});

describe('GET /api/auth/me', () => {
  it('returns the current user for a valid token', async () => {
    const user = await createUser();
    const login = await api()
      .post('/api/auth/login')
      .send({ email: user.email, password: PASSWORD });

    const res = await api()
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${login.body.data.token}`);

    expect(res.status).toBe(200);
    expect(res.body.data.email).toBe(user.email);
    expect(res.body.data.passwordHash).toBeUndefined();
  });

  it('rejects a missing token', async () => {
    const res = await api().get('/api/auth/me');
    expect(res.status).toBe(401);
  });

  it('rejects a tampered token', async () => {
    const res = await api().get('/api/auth/me').set('Authorization', 'Bearer abc.def.ghi');
    expect(res.status).toBe(401);
    expect(res.body.message).toBe('Invalid token');
  });

  it('rejects an expired token', async () => {
    const user = await createUser();
    const expired = jwt.sign(
      { sub: user.id, role: user.role, exp: Math.floor(Date.now() / 1000) - 60 },
      process.env.JWT_SECRET,
    );
    const res = await api().get('/api/auth/me').set('Authorization', `Bearer ${expired}`);
    expect(res.status).toBe(401);
    expect(res.body.message).toMatch(/expired/i);
  });

  it('rejects a valid token once the user is deactivated', async () => {
    const user = await createUser();
    const login = await api()
      .post('/api/auth/login')
      .send({ email: user.email, password: PASSWORD });
    user.isActive = false;
    await user.save();

    const res = await api()
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${login.body.data.token}`);
    expect(res.status).toBe(401);
  });
});

describe('unknown routes', () => {
  it('return 404 in the standard error shape', async () => {
    const res = await api().get('/api/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
  });
});
