import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadModule } from './helpers/loadModule.mjs';

function environment() {
  const sockets = [];
  const timers = [];
  class FakeWebSocket {
    static OPEN = 1;
    readyState = 0;
    sent = [];
    constructor(url) { this.url = url; sockets.push(this); }
    send(data) { this.sent.push(JSON.parse(data)); }
    close() { this.readyState = 3; }
    open() { this.readyState = 1; this.onopen?.(); }
    fail(code = 1006) { this.readyState = 3; this.onclose?.({ code }); }
  }
  const listeners = new Map();
  const target = { addEventListener: (type, fn) => listeners.set(type, fn), removeEventListener: type => listeners.delete(type) };
  const globals = {
    WebSocket: FakeWebSocket,
    setTimeout: (fn, ms) => { timers.push({ fn, ms }); return timers.length; },
    clearTimeout: () => {},
    window: target,
    document: { ...target, hasFocus: () => true, visibilityState: 'visible' },
  };
  return { globals, sockets, timers, listeners };
}

test('parses launch fragments and ports', () => {
  const { launchPort, parseBridgePort } = loadModule('lib/agentBridge.ts');
  assert.equal(launchPort('#mcp=45678'), 45678);
  assert.equal(launchPort('#share=v1.abc'), null);
  assert.equal(launchPort('#mcp=80'), null, 'privileged ports are refused');
  assert.equal(parseBridgePort(''), null);
});

test('connects to loopback, says hello, answers requests and reconnects with backoff', async () => {
  const env = environment();
  const { connectAgentBridge, reconnectDelays } = loadModule('lib/agentBridge.ts', env.globals);
  const statuses = [];
  const stop = connectAgentBridge({
    port: 45678,
    onStatus: status => statuses.push(status),
    handle: (method, params) => { if (method === 'boom') throw new Error('nope'); return { method, params }; },
  });
  const [first] = env.sockets;
  assert.equal(first.url, 'ws://127.0.0.1:45678');
  first.open();
  assert.deepEqual(first.sent[0], { type: 'hello', protocol: 1, focused: true, visible: true });

  first.onmessage({ data: JSON.stringify({ type: 'request', id: 'a', method: 'getActiveDocument' }) });
  first.onmessage({ data: JSON.stringify({ type: 'request', id: 'b', method: 'boom' }) });
  first.onmessage({ data: 'not json' });
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(first.sent.slice(1).sort((a, b) => a.id.localeCompare(b.id)), [
    { type: 'response', id: 'a', result: { method: 'getActiveDocument' } },
    { type: 'response', id: 'b', error: { message: 'nope' } },
  ]);

  first.fail();
  for (let i = 0; i < 5; i++) {
    env.timers.at(-1).fn();
    env.sockets.at(-1).fail();
  }
  assert.deepEqual(env.timers.map(timer => timer.ms), [...reconnectDelays, 30_000, 30_000]);
  env.timers.at(-1).fn();
  const timersBefore = env.timers.length;
  env.sockets.at(-1).fail(4000);
  assert.equal(statuses.at(-1), 'outdated');
  assert.equal(env.timers.length, timersBefore, 'protocol mismatch stops retrying');
  stop();
  assert.equal(env.timers.length, timersBefore);
  assert.equal(statuses.at(-1), 'off');
  assert.equal(env.listeners.size, 0, 'focus listeners removed');
});
