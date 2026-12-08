// The Netlify function (netlify/functions/api.js), called the way Netlify
// calls it. Uses a throwaway in-memory MongoDB, never the Atlas database.
process.env.NODE_ENV = 'test';

const assert = require('node:assert/strict');
const { after, before, describe, test } = require('node:test');

const { MongoMemoryServer } = require('mongodb-memory-server');

const { disconnectDatabase, isDatabaseConnected } = require('../src/db');

let mongo;
let handler;

before(async () => {
  mongo = await MongoMemoryServer.create();
  process.env.MONGODB_URI = mongo.getUri();
  process.env.MONGODB_DB = 'pathivox-netlify-test';
  // Loaded only now, so the function's config sees the database above.
  ({ handler } = require('../netlify/functions/api'));
});

after(async () => {
  await disconnectDatabase();
  await mongo.stop();
});

/** A request as Netlify hands it to the function; the reply's body parsed. */
async function call(method, path, { body, headers = {} } = {}) {
  const reply = await handler(
    {
      httpMethod: method,
      path,
      headers: { 'content-type': 'application/json', ...headers },
      multiValueHeaders: {},
      queryStringParameters: {},
      multiValueQueryStringParameters: {},
      body: body === undefined ? null : JSON.stringify(body),
      isBase64Encoded: false,
    },
    {},
  );
  return { ...reply, json: reply.body ? JSON.parse(reply.body) : undefined };
}

describe('Netlify function', () => {
  test('the first request connects to the database', async () => {
    assert.equal(isDatabaseConnected(), false);
    const reply = await call('GET', '/api/health');
    assert.equal(reply.statusCode, 200);
    assert.deepEqual(reply.json, { status: 'ok', database: 'connected' });
  });

  test('also answers on the direct function address', async () => {
    const reply = await call('GET', '/.netlify/functions/api/health');
    assert.equal(reply.statusCode, 200);
    assert.equal(reply.json.status, 'ok');
  });

  test('sign up, log in and fetch the account', async () => {
    const signUp = await call('POST', '/api/auth/register', {
      body: {
        name: 'Asha Rao',
        email: 'asha@example.com',
        phone: '+91 98765 43210',
        password: 'longenough',
        acceptedPrivacyPolicy: true,
      },
    });
    assert.equal(signUp.statusCode, 201);
    assert.equal(signUp.json.user.email, 'asha@example.com');

    const again = await call('POST', '/api/auth/register', {
      body: {
        name: 'Someone Else',
        email: 'asha@example.com',
        phone: '+91 11111 22222',
        password: 'longenough',
        acceptedPrivacyPolicy: true,
      },
    });
    assert.equal(again.statusCode, 409);
    assert.equal(again.json.error.code, 'EMAIL_TAKEN');

    const login = await call('POST', '/api/auth/login', {
      body: { email: 'asha@example.com', password: 'longenough' },
    });
    assert.equal(login.statusCode, 200);

    const me = await call('GET', '/api/auth/me', {
      headers: { authorization: `Bearer ${login.json.token}` },
    });
    assert.equal(me.statusCode, 200);
    assert.equal(me.json.user.name, 'Asha Rao');
  });

  test('allows calls from the app on any origin', async () => {
    const reply = await call('GET', '/api/health', {
      headers: { origin: 'http://localhost:5000' },
    });
    assert.equal(reply.headers['access-control-allow-origin'], '*');
  });

  test('unknown endpoints and bad JSON get the usual JSON errors', async () => {
    const missing = await call('GET', '/api/nothing-here');
    assert.equal(missing.statusCode, 404);
    assert.equal(missing.json.error.code, 'NOT_FOUND');

    const reply = await handler(
      {
        httpMethod: 'POST',
        path: '/api/auth/login',
        headers: { 'content-type': 'application/json' },
        body: '{not json',
        isBase64Encoded: false,
      },
      {},
    );
    assert.equal(reply.statusCode, 400);
    assert.equal(JSON.parse(reply.body).error.code, 'INVALID_JSON');
  });
});
