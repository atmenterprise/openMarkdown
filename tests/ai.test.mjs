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

test('keys stay in the session unless remembered, and never in both places', () => {
  const { api, localStorage, sessionStorage } = credentials();
  api.saveConnection(connection, false);
  assert.equal(localStorage.values.size, 0);
  assert.equal(api.loadConnection().remembered, false);
  assert.equal(api.loadConnection().connection.key, 'secret');
  api.saveConnection(connection, true);
  assert.equal(sessionStorage.values.size, 0);
  assert.equal(api.loadConnection().remembered, true);
  api.saveConnection(connection, false);
  assert.equal(localStorage.values.size, 0);
  api.forgetConnection();
  assert.equal(api.loadConnection(), null);
  assert.equal(sessionStorage.values.size + localStorage.values.size, 0);
});

test('a stored key is not used with an address it was not entered for', () => {
  const { api } = credentials();
  for (const change of [{ provider: 'anthropic' }, { provider: 'openai', baseUrl: 'https://evil.dev' }, { baseUrl: 'http://x.dev/v1' }, { provider: 'nope' }, { model: '' }]) {
    api.saveConnection({ ...connection, ...change }, true);
    assert.equal(api.loadConnection(), null, JSON.stringify(change));
  }
});

test('accepts HTTPS and local addresses only', () => {
  const { parseBaseUrl } = credentials().api;
  assert.equal(parseBaseUrl(' https://openrouter.ai/api/v1/ ').url, 'https://openrouter.ai/api/v1');
  assert.equal(parseBaseUrl('http://localhost:11434/v1/chat/completions?x=1').url, 'http://localhost:11434/v1');
  assert.equal(parseBaseUrl('http://127.0.0.1:1234').url, 'http://127.0.0.1:1234');
  for (const bad of ['', 'openrouter.ai', 'http://x.dev', 'http://localhost.evil.dev', 'http://127.0.0.1.evil.dev', 'https://k:s@x.dev', 'javascript:alert(1)', 'ftp://x.dev']) {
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
async function withServer(respond, visit) {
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
  const provider = openaiCompatible({ ...connection, baseUrl: `http://127.0.0.1:${server.address().port}/v1` });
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
