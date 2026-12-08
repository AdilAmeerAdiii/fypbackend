// Run with `npm test` (Node's built-in test runner). Uses a throwaway
// in-memory MongoDB, never the Atlas database in .env.
process.env.NODE_ENV = 'test';

const assert = require('node:assert/strict');
const { after, afterEach, before, beforeEach, describe, test } = require('node:test');

const { MongoMemoryServer } = require('mongodb-memory-server');
const request = require('supertest');

const { createApp } = require('../src/app');
const { connectDatabase, disconnectDatabase } = require('../src/db');
const User = require('../src/models/User');

let mongo;
const app = createApp();

before(async () => {
  mongo = await MongoMemoryServer.create();
  await connectDatabase(mongo.getUri(), 'pathivox-test');
});

afterEach(() => User.deleteMany({}));

after(async () => {
  await disconnectDatabase();
  await mongo.stop();
});

/** Every key in [expected] has that value in [actual]. */
function assertHas(actual, expected) {
  for (const [key, value] of Object.entries(expected)) {
    assert.deepEqual(actual[key], value, `${key}`);
  }
}

const asha = {
  name: 'Asha Rao',
  email: 'Asha@Example.com',
  phone: '+91 98765 43210',
  password: 'longenough',
  acceptedPrivacyPolicy: true,
};

const register = (body = asha) => request(app).post('/api/auth/register').send(body);
const login = (body) => request(app).post('/api/auth/login').send(body);

describe('POST /api/auth/register', () => {
  test('saves the account and signs the user in', async () => {
    const res = await register();

    assert.equal(res.status, 201);
    assert.equal(typeof res.body.token, 'string');
    assert.deepEqual(Object.keys(res.body.user).sort(), ['createdAt', 'email', 'id', 'name', 'phone']);
    assertHas(res.body.user, {
      name: 'Asha Rao',
      email: 'asha@example.com',
      phone: '+919876543210',
    });

    const saved = await User.findOne({ email: 'asha@example.com' }).select('+passwordHash');
    assert.ok(!saved.passwordHash.includes('longenough'));
    assert.match(saved.passwordHash, /^\$2[aby]\$/);
    assert.ok(saved.acceptedPrivacyPolicyAt instanceof Date);
  });

  test('an email can only be used once (in any letter case)', async () => {
    await register();
    const res = await register({ ...asha, email: 'ASHA@example.com', phone: '9000000001' });

    assert.equal(res.status, 409);
    assertHas(res.body.error, { code: 'EMAIL_TAKEN', field: 'email' });
    assert.equal(await User.countDocuments(), 1);
  });

  test('a phone number can only be used once (however it is written)', async () => {
    await register();
    const res = await register({ ...asha, email: 'other@example.com', phone: '+91-98765-43210' });

    assert.equal(res.status, 409);
    assertHas(res.body.error, {
      code: 'PHONE_TAKEN',
      field: 'phone',
      message: 'An account with this phone number already exists.',
    });
    assert.equal(await User.countDocuments(), 1);
  });

  for (const [field, change] of [
    ['name', { name: ' ' }],
    ['email', { email: 'asha@' }],
    ['phone', { phone: '12' }],
    ['password', { password: 'short' }],
    ['acceptedPrivacyPolicy', { acceptedPrivacyPolicy: false }],
  ]) {
    test(`rejects a bad ${field}`, async () => {
      const res = await register({ ...asha, ...change });

      assert.equal(res.status, 400);
      assertHas(res.body.error, { code: 'VALIDATION_ERROR', field });
      assert.equal(await User.countDocuments(), 0);
    });
  }
});

describe('POST /api/auth/login', () => {
  beforeEach(() => register());

  test('the right email (any case) and password sign in', async () => {
    const res = await login({ email: ' asha@EXAMPLE.com ', password: 'longenough' });

    assert.equal(res.status, 200);
    assert.equal(typeof res.body.token, 'string');
    assert.equal(res.body.user.email, 'asha@example.com');
    assert.equal(res.body.user.passwordHash, undefined);
  });

  test('a wrong password or unknown email get the same answer', async () => {
    const wrongPassword = await login({ email: asha.email, password: 'wrong-password' });
    const unknown = await login({ email: 'nobody@example.com', password: 'longenough' });

    for (const res of [wrongPassword, unknown]) {
      assert.equal(res.status, 401);
      assert.deepEqual(res.body.error, {
        code: 'INVALID_CREDENTIALS',
        message: 'Email or password is incorrect.',
      });
    }
  });

  test('empty fields are a validation error', async () => {
    const res = await login({ email: '', password: '' });
    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, 'VALIDATION_ERROR');
  });
});

describe('GET /api/auth/me', () => {
  const me = (token) => {
    const req = request(app).get('/api/auth/me');
    return token ? req.set('Authorization', `Bearer ${token}`) : req;
  };

  test('returns the account the token belongs to', async () => {
    const { token } = (await register()).body;
    const res = await me(token);

    assert.equal(res.status, 200);
    assertHas(res.body.user, { name: 'Asha Rao', email: 'asha@example.com' });
  });

  test('without a token, or with a bad one, says to log in again', async () => {
    const none = await me();
    const bad = await me('nonsense');

    assert.equal(none.status, 401);
    assert.equal(none.body.error.code, 'NOT_SIGNED_IN');
    assert.equal(bad.status, 401);
    assert.equal(bad.body.error.code, 'INVALID_TOKEN');
  });

  test('the token of a deleted account no longer works', async () => {
    const { token } = (await register()).body;
    await User.deleteMany({});

    assert.equal((await me(token)).status, 401);
  });
});

describe('the rest', () => {
  test('health says whether the database is connected', async () => {
    const res = await request(app).get('/api/health');
    assert.deepEqual(res.body, { status: 'ok', database: 'connected' });
  });

  test('unknown paths and broken JSON get clear errors', async () => {
    assert.equal((await request(app).get('/api/nope')).body.error.code, 'NOT_FOUND');
    const broken = await request(app)
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .send('{not json');
    assert.equal(broken.status, 400);
    assert.equal(broken.body.error.code, 'INVALID_JSON');
  });

  test('the browser app may call the API (CORS)', async () => {
    const res = await request(app)
      .options('/api/auth/login')
      .set('Origin', 'http://localhost:53000')
      .set('Access-Control-Request-Method', 'POST')
      .set('Access-Control-Request-Headers', 'content-type');
    assert.equal(res.status, 204);
    assert.equal(res.headers['access-control-allow-origin'], '*');
  });

  test('without the database, sign-up and login answer 503', async () => {
    await disconnectDatabase();
    try {
      const res = await register();
      assert.equal(res.status, 503);
      assert.equal(res.body.error.code, 'DATABASE_UNAVAILABLE');
      assert.equal((await request(app).get('/api/health')).body.database, 'disconnected');
    } finally {
      await connectDatabase(mongo.getUri(), 'pathivox-test');
    }
  });
});
