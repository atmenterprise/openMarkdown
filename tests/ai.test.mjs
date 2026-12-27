import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { loadModule } from './helpers/loadModule.mjs';

function storage() {
  const values = new Map();
  return { values, getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) };
}
const connection = { provider: 'custom', baseUrl: 'https://x.dev/v1', key: 'secret', model: 'm' };
function credentials() {
  const globals = { localStorage: storage(), sessionStorage: storage(), URL };
  return { ...globals, api: loadModule('lib/ai/credentials.ts', globals) };
}

test('keys saved by earlier versions are removed, and no key is ever stored', () => {
  const { api, localStorage, sessionStorage } = credentials();
  for (const store of [localStorage, sessionStorage]) store.setItem('openmarkdown_model_connection', JSON.stringify(connection));
  api.removeSavedKeys();
  assert.equal(sessionStorage.values.size + localStorage.values.size, 0);
  api.saveChoice(connection);
  assert.equal(JSON.stringify([...localStorage.values, ...sessionStorage.values]).includes('secret'), false);
  assert.deepEqual({ ...api.loadChoice() }, { provider: 'custom', baseUrl: 'https://x.dev/v1', model: 'm' });
  api.forgetChoice();
  assert.equal(api.loadChoice(), null);
});

test('a stored choice with an address that does not belong to it is ignored', () => {
  const { api, localStorage } = credentials();
  for (const change of [{ provider: 'anthropic' }, { provider: 'openrouter' }, { provider: 'openai', baseUrl: 'https://evil.dev' }, { baseUrl: 'http://x.dev/v1' }, { provider: 'toString' }, { model: '' }]) {
    api.saveChoice({ ...connection, ...change });
    assert.equal(api.loadChoice(), null, JSON.stringify(change));
  }
  localStorage.setItem('openmarkdown_model_choice', '{nope');
  assert.equal(api.loadChoice(), null);
});

test('refuses admin keys', () => {
  const { keyProblem } = credentials().api;
  for (const key of ['sk-ant-admin01-x', ' sk-admin-x']) assert.ok(keyProblem(key), key);
  for (const key of ['', 'sk-ant-api03-x', 'sk-proj-admin', 'sk-or-v1-x']) assert.equal(keyProblem(key), null, key);
});

test('accepts HTTPS and local addresses only', () => {
  const { parseBaseUrl } = credentials().api;
  assert.equal(parseBaseUrl(' https://openrouter.ai/api/v1/ ').url, 'https://openrouter.ai/api/v1');
  assert.equal(parseBaseUrl('http://localhost:11434/v1/chat/completions?x=1').url, 'http://localhost:11434/v1');
  assert.equal(parseBaseUrl('http://127.0.0.1:1234').url, 'http://127.0.0.1:1234');
  for (const bad of ['', 'openrouter.ai', 'http://x.dev', 'http://localhost.evil.dev', 'http://127.0.0.1.evil.dev', 'https://k:s@x.dev', 'javascript:alert(1)', 'http://[::1]:11434', 'http://127.0.0.2:1', 'ftp://x.dev']) {
    assert.ok(parseBaseUrl(bad).problem, bad);
  }
});

test('parses events however the network splits them', () => {
  const { createEventParser } = loadModule('lib/ai/sse.ts');
  const source = ': hi\r\n\r\ndata: {"a":1}\r\n\r\nevent: x\ndata: one\ndata:two\n\ndata: last';
  for (let size = 1; size <= source.length; size++) {
    const seen = [];
    const parser = createEventParser(data => seen.push(data));
    for (let index = 0; index < source.length; index += size) parser.push(source.slice(index, index + size));
    parser.end();
    assert.deepEqual(seen, ['{"a":1}', 'one\ntwo', 'last'], `chunks of ${size}`);
  }
});

/** Run `visit` against a real local server that answers with `respond`. */
async function withServer(respond, visit, id = 'custom') {
  const requests = [];
  const server = createServer(async (request, response) => {
    let body = '';
    for await (const chunk of request) body += chunk;
    requests.push({ url: request.url, headers: request.headers, body: body && JSON.parse(body) });
    respond(response, request);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const globals = { fetch, URL, TextDecoderStream, Error, AbortController };
  const { openaiCompatible } = loadModule('lib/ai/openaiCompatible.ts', globals);
  const provider = openaiCompatible({ ...connection, provider: id, baseUrl: `http://127.0.0.1:${server.address().port}/v1` });
  const chat = (extra = {}) => {
    let streamed = '';
    return provider.chat({ system: 'S', messages: [{ role: 'user', content: 'U' }], signal: new AbortController().signal, onText: text => { streamed += text; }, ...extra })
      .then(result => ({ ...result, streamed }));
  };
  try { await visit({ provider, chat, requests }); } finally { server.closeAllConnections(); server.close(); }
}
const events = (...items) => response => { for (const item of items) response.write(`data: ${typeof item === 'string' ? item : JSON.stringify(item)}\n\n`); response.end(); };
const delta = (content, finish_reason = null) => ({ model: 'served', choices: [{ delta: { content }, finish_reason }] });

test('streams a reply and sends the key only as a bearer token', () => withServer(
  events(delta('Hé'), delta('llo'), delta('', 'stop'), { choices: [], usage: { prompt_tokens: 3, completion_tokens: 2 } }, '[DONE]'),
  async ({ chat, requests }) => {
    assert.deepEqual(await chat(), { text: 'Héllo', streamed: 'Héllo', outcome: 'complete', model: 'served', inputTokens: 3, outputTokens: 2 });
    assert.equal(requests[0].url, '/v1/chat/completions');
    assert.equal(requests[0].headers.authorization, 'Bearer secret');
    assert.deepEqual(requests[0].body.messages, [{ role: 'system', content: 'S' }, { role: 'user', content: 'U' }]);
  }));

test('tells finished replies from cut-short and refused ones', async () => {
  for (const [last, outcome] of [[delta('', 'length'), 'cut-short'], [delta('x'), 'cut-short'], [delta('', 'content_filter'), 'refused']]) {
    await withServer(events(delta('a'), last), async ({ chat }) => assert.equal((await chat()).outcome, outcome));
  }
});

test('explains failures without showing the key', async () => {
  const cases = [[401, {}, /did not accept the API key/], [429, {}, /limiting requests/], [429, { error: { message: 'x', code: 'insufficient_quota' } }, /no credit/],
    [404, { error: { message: 'no such model' } }, /no such model/], [503, {}, /having trouble/], [400, { error: { message: 'bad field' } }, /bad field/]];
  for (const [status, body, message] of cases) {
    await withServer(response => { response.statusCode = status; response.end(JSON.stringify(body)); }, async ({ chat }) => {
      await assert.rejects(chat(), error => message.test(error.message) && error.status === status && !error.message.includes('secret'));
    });
  }
  await withServer(events({ error: { message: 'overloaded' } }), ({ chat }) => assert.rejects(chat(), /overloaded/));
  await withServer(response => response.destroy(), ({ chat }) => assert.rejects(chat(), /Could not reach/));
  await withServer(response => { response.statusCode = 302; response.setHeader('Location', 'https://example.com/'); response.end(); }, ({ chat }) => assert.rejects(chat(), /Could not reach/));
});

test('stops when asked', () => withServer(response => response.write(`data: ${JSON.stringify(delta('a'))}\n\n`), async ({ chat }) => {
  const controller = new AbortController();
  await assert.rejects(chat({ signal: controller.signal, onText: () => controller.abort() }), { name: 'AbortError' });
}));

test('lists models', () => withServer(response => response.end(JSON.stringify({ data: [{ id: 'b' }, { id: 'a' }, {}] })), async ({ provider }) => {
  assert.deepEqual((await provider.listModels()).map(model => model.id).join(), 'a,b');
}));

test('Gemini: lists chat models by their short names, and explains a wrong key', async () => {
  const data = ['models/gemini-2.5-pro', 'models/gemini-2.5-flash', 'models/gemini-embedding-001', 'models/imagen-4', 'models/gemini-2.5-flash-image', 'models/veo-3'].map(id => ({ id }));
  await withServer(response => response.end(JSON.stringify({ data })), async ({ provider }) => {
    assert.equal((await provider.listModels()).map(model => model.id).join(), 'gemini-2.5-flash,gemini-2.5-pro');
  }, 'gemini');
  await withServer(response => { response.statusCode = 400; response.end(JSON.stringify([{ error: { code: 400, message: 'Please pass a valid API key', status: 'INVALID_ARGUMENT' } }])); },
    ({ provider }) => assert.rejects(provider.listModels(), /Gemini did not accept the API key/), 'gemini');
  // The free tier says this about its per-minute limits too, so it does not mean that credit has run out.
  await withServer(response => { response.statusCode = 429; response.end(JSON.stringify([{ error: { message: 'You exceeded your current quota' } }])); },
    ({ chat }) => assert.rejects(chat(), /limiting requests/), 'gemini');
});

/** The sign-in with a fake popup and OpenRouter. `answer` sends what the popup would report. */
function signIn({ status = 200, body = { key: 'new-key' }, blocked = false } = {}) {
  const channels = new Set();
  class BroadcastChannel {
    constructor() { channels.add(this); }
    postMessage(data) { for (const channel of channels) if (channel !== this) channel.onmessage?.({ data }); }
    close() { channels.delete(this); }
  }
  const popup = { opener: {}, location: { href: '' }, closed: false, close() { this.closed = true; } };
  const requests = [];
  const globals = {
    BroadcastChannel, crypto, TextEncoder, URL, URLSearchParams, btoa, Uint8Array,
    window: { open: () => blocked ? null : popup, location: { href: 'https://app.dev/editor/?open-file#x' } },
    // The real one would hold the process open for ten minutes.
    setTimeout: () => 0,
    fetch: async (url, init) => { requests.push({ url, body: JSON.parse(init.body) }); return new Response(JSON.stringify(body), { status }); },
  };
  const api = loadModule('lib/ai/openrouterSignIn.ts', globals);
  const controller = new AbortController();
  const result = api.signInToOpenRouter(controller.signal);
  result.catch(() => {});
  return { api, popup, requests, channels, controller, result, ready: async () => {
    while (!popup.location.href) await new Promise(resolve => setImmediate(resolve));
    return new URL(popup.location.href).searchParams;
  } };
}

test('the PKCE challenge matches the example in RFC 7636', async () => {
  assert.equal(await signIn({ blocked: true }).api.createChallenge('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk'), 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM');
});

test('signing in trades the code for a key and ignores answers with another state', async () => {
  const { api, popup, requests, channels, result, ready } = signIn();
  const query = await ready();
  assert.equal(popup.opener, null);
  assert.equal(query.get('callback_url'), 'https://app.dev/editor/?openrouter-sign-in=1');
  assert.equal([query.get('limit'), query.get('expiration'), query.get('code_challenge_method')].join(), '5,1-day,S256');
  api.reportCallback({ code: 'forged', state: 'other' });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(requests.length, 0);
  api.reportCallback(api.readCallback(`?openrouter-sign-in=1&code=good&state=${query.get('state')}`));
  assert.equal(await result, 'new-key');
  assert.equal(requests.length, 1);
  assert.equal(requests[0].body.code, 'good');
  assert.equal(await api.createChallenge(requests[0].body.code_verifier), query.get('code_challenge'));
  assert.ok(popup.closed && !channels.size);
});

test('a sign-in can be declined, cancelled, blocked or fail', async () => {
  const declined = signIn();
  await declined.ready();
  declined.api.reportCallback(declined.api.readCallback('?openrouter-sign-in=1'));
  await assert.rejects(declined.result, /not approved/);
  const cancelled = signIn();
  await cancelled.ready();
  cancelled.controller.abort();
  await assert.rejects(cancelled.result, { name: 'AbortError' });
  assert.ok(cancelled.popup.closed);
  await assert.rejects(signIn({ blocked: true }).result, /blocked/);
  for (const options of [{ status: 403 }, { body: {} }]) {
    const failed = signIn(options);
    failed.api.reportCallback({ code: 'c', state: (await failed.ready()).get('state') });
    await assert.rejects(failed.result, /OpenRouter/);
  }
  assert.equal(declined.api.readCallback('?open-file'), null);
});
