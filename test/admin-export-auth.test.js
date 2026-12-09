'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');

test('admin configuration has no built-in credential when ADMIN_KEY is unset', () => {
  const configPath = require.resolve('../config');
  const original = process.env.ADMIN_KEY;
  delete process.env.ADMIN_KEY;
  delete require.cache[configPath];
  const config = require('../config');
  delete require.cache[configPath];
  if (original === undefined) delete process.env.ADMIN_KEY;
  else process.env.ADMIN_KEY = original;

  assert.equal(config.adminKey, '');
});

function getExportHandler(adminKey, storeState) {
  const routes = [];
  const router = {
    get(path, handler) { routes.push({ method: 'get', path, handler }); },
    post(path, handler) { routes.push({ method: 'post', path, handler }); }
  };
  const originalLoad = Module._load;
  const routePath = require.resolve('../routes/reports');
  Module._load = function (request, parent, isMain) {
    if (request === 'express') return { Router: () => router };
    if (request === '../config') return { adminKey, shop: {} };
    if (request === '../lib/store') return { read: () => { storeState.reads++; return { ok: true }; } };
    if (request === '../lib/reports' || request === '../lib/pricing' || request === '../lib/coupons') return {};
    return originalLoad.call(this, request, parent, isMain);
  };

  delete require.cache[routePath];
  try {
    require(routePath);
  } finally {
    Module._load = originalLoad;
    delete require.cache[routePath];
  }

  return routes.find(route => route.method === 'get' && route.path === '/admin/export').handler;
}

function response() {
  return {
    status: null,
    body: null,
    sendStatus(code) { this.status = code; },
    json(body) { this.status = 200; this.body = body; }
  };
}

test('admin export rejects query-string credentials and accepts only the configured header', () => {
  const state = { reads: 0 };
  const handler = getExportHandler('test-secret', state);
  const queryResponse = response();
  handler({ query: { key: 'test-secret' }, get: () => undefined }, queryResponse);

  assert.equal(queryResponse.status, 403);
  assert.equal(state.reads, 0);

  const headerResponse = response();
  handler({ query: {}, get: name => name === 'x-admin-key' ? 'test-secret' : undefined }, headerResponse);
  assert.equal(headerResponse.status, 200);
  assert.deepEqual(headerResponse.body, { ok: true });
  assert.equal(state.reads, 1);
});
