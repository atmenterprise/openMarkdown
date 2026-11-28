import assert from 'node:assert/strict';
import { createServer } from 'node:net';
import { test } from 'node:test';
import { setTimeout as wait } from 'node:timers/promises';
import { WebSocket } from 'ws';
import { Bridge } from '../dist/bridge.js';

async function freePort() {
  const server = createServer();
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  await new Promise(resolve => server.close(resolve));
  return port;
}

/** A fake openMarkdown tab: answers requests with `answer(method, params)`. */
async function tab(port, { origin = 'https://atmenterprise.github.io', focused = true, answer = method => ({ from: method }), host } = {}) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}`, { ...(origin !== null && { origin }), headers: host ? { host } : {} });
  await new Promise((resolve, reject) => { ws.once('open', resolve); ws.once('error', reject); ws.once('unexpected-response', (_req, res) => reject(new Error(`HTTP ${res.statusCode}`))); });
  ws.on('message', async data => {
    const message = JSON.parse(data);
    if (message.type !== 'request') return;
    try { ws.send(JSON.stringify({ type: 'response', id: message.id, result: await answer(message.method, message.params) })); }
    catch (error) { ws.send(JSON.stringify({ type: 'response', id: message.id, error: { message: error.message } })); }
  });
  ws.send(JSON.stringify({ type: 'hello', protocol: 1, focused, visible: true }));
  await wait(30);
  return ws;
}

test('routes requests to a connected tab and relays its errors', async t => {
  const port = await freePort();
  const bridge = new Bridge({ port });
  t.after(() => bridge.stop());
  await bridge.start();
  assert.equal(bridge.mode, 'hub');
  await assert.rejects(bridge.call('getActiveDocument'), /No openMarkdown editor is connected/);

  const ws = await tab(port, { answer: method => { if (method === 'scrollToHeading') throw new Error('No heading matches'); return { fileName: 'a.md' }; } });
  t.after(() => ws.close());
  assert.deepEqual(await bridge.call('getActiveDocument'), { fileName: 'a.md' });
  await assert.rejects(bridge.call('scrollToHeading', { headingText: 'x' }), /No heading matches/);
  assert.equal((await bridge.status()).tabs, 1);
});

test('refuses other websites, missing origins and rebinding hosts; allows local development', async t => {
  const port = await freePort();
  const bridge = new Bridge({ port });
  t.after(() => bridge.stop());
  await bridge.start();
  await assert.rejects(tab(port, { origin: 'https://evil.example' }), /HTTP 403/);
  await assert.rejects(tab(port, { origin: 'https://atmenterprise.github.io.evil.example' }), /HTTP 403/);
  await assert.rejects(tab(port, { origin: null }), /HTTP 403/, 'no Origin and no relay header');
  await assert.rejects(tab(port, { host: `rebind.example:${port}` }), /HTTP 403/);
  const dev = await tab(port, { origin: 'http://localhost:5173' });
  dev.close();
  const app = await tab(port, { origin: 'https://openmarkdown.appsthatmatter.uk' });
  app.close();
});

test('times out unanswered requests', async t => {
  const port = await freePort();
  const bridge = new Bridge({ port, requestTimeoutMs: 150 });
  t.after(() => bridge.stop());
  await bridge.start();
  const ws = await tab(port, { answer: () => new Promise(() => {}) });
  t.after(() => ws.close());
  const started = Date.now();
  await assert.rejects(bridge.call('getActiveDocument'), /did not answer "getActiveDocument" within/);
  assert.ok(Date.now() - started < 1000);
});

test('sends commands to the most recently focused tab', async t => {
  const port = await freePort();
  const bridge = new Bridge({ port });
  t.after(() => bridge.stop());
  await bridge.start();
  const first = await tab(port, { answer: () => 'first' });
  const second = await tab(port, { answer: () => 'second', focused: false });
  t.after(() => { first.close(); second.close(); });
  assert.equal(await bridge.call('focus'), 'first', 'a background tab that connects later does not take over');
  second.send(JSON.stringify({ type: 'focus', focused: true, visible: true }));
  await wait(30);
  assert.equal(await bridge.call('focus'), 'second');
  second.close();
  await wait(50);
  assert.equal(await bridge.call('focus'), 'first', 'falls back when the active tab closes');
});

test('a second process relays through the first and takes over when it exits', async t => {
  const port = await freePort();
  const hub = new Bridge({ port });
  const relay = new Bridge({ port });
  t.after(() => Promise.all([hub.stop(), relay.stop()]));
  await hub.start();
  await relay.start();
  assert.equal(relay.mode, 'relay');
  await assert.rejects(relay.call('getActiveDocument'), /No openMarkdown editor is connected/);

  const ws = await tab(port, { answer: () => 'via hub' });
  assert.equal(await relay.call('getActiveDocument'), 'via hub');
  const waiting = relay.waitForTab(3000);
  assert.equal(await waiting, true);

  await hub.stop();
  ws.close();
  for (let i = 0; i < 50 && relay.mode !== 'hub'; i++) await wait(100);
  assert.equal(relay.mode, 'hub', 'relay took over the port');
  const again = await tab(port, { answer: () => 'after failover' });
  t.after(() => again.close());
  assert.equal(await relay.call('getActiveDocument'), 'after failover');
});

test('explains when the port belongs to another program', async t => {
  const port = await freePort();
  const squatter = createServer(socket => { socket.resume(); socket.end('HTTP/1.1 200 OK\r\n\r\n'); });
  await new Promise(resolve => squatter.listen(port, '127.0.0.1', resolve));
  const bridge = new Bridge({ port });
  t.after(async () => { await bridge.stop(); await new Promise(resolve => squatter.close(resolve)); });
  void bridge.start();
  await wait(300);
  await assert.rejects(bridge.call('getActiveDocument'), /in use by a program that is not openmarkdown-mcp.*OPENMARKDOWN_MCP_PORT/);
});

test('waitForTab resolves when a tab connects and false on timeout', async t => {
  const port = await freePort();
  const bridge = new Bridge({ port });
  t.after(() => bridge.stop());
  await bridge.start();
  assert.equal(await bridge.waitForTab(100), false);
  const waiting = bridge.waitForTab(3000);
  const ws = await tab(port);
  t.after(() => ws.close());
  assert.equal(await waiting, true);
});
