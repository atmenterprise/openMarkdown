import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadModule } from './helpers/loadModule.mjs';

function load(fetch) {
  return loadModule('lib/subscription.ts', { fetch, FormData, Error });
}

test('posts the email, name and product to the Apps That Matter list', async () => {
  const calls = [];
  const { submitSubscription, subscriptionEndpoint } = load(async (url, init) => { calls.push({ url, init }); return { ok: true }; });
  await submitSubscription({ email: '  reader@example.com ', name: ' Ada ', product: 'All products' });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, subscriptionEndpoint);
  assert.equal(calls[0].init.method, 'POST');
  const body = calls[0].init.body;
  assert.equal(body.get('email'), 'reader@example.com');
  assert.equal(body.get('name'), 'Ada');
  assert.equal(body.get('product interested in'), 'All products');
  assert.equal(body.get('source'), 'openMarkdown');
});

test('defaults the product to openMarkdown and leaves out an empty name', async () => {
  let body;
  const { submitSubscription } = load(async (_url, init) => { body = init.body; return { ok: true }; });
  await submitSubscription({ email: 'reader@example.com', name: '  ' });
  assert.equal(body.get('product interested in'), 'OpenMarkdown');
  assert.equal(body.has('name'), false);
});

test('rejects an invalid email without sending anything', async () => {
  let sent = false;
  const { submitSubscription } = load(async () => { sent = true; return { ok: true }; });
  await assert.rejects(submitSubscription({ email: 'not-an-email' }), /valid email/);
  assert.equal(sent, false);
});

test('explains network and server failures', async () => {
  const offline = load(async () => { throw new TypeError('Failed to fetch'); });
  await assert.rejects(offline.submitSubscription({ email: 'reader@example.com' }), /couldn’t reach/);
  const refused = load(async () => ({ ok: false }));
  await assert.rejects(refused.submitSubscription({ email: 'reader@example.com' }), /couldn’t save/);
});
