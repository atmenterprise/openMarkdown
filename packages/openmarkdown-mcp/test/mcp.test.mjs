import assert from 'node:assert/strict';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { setTimeout as wait } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { WebSocket } from 'ws';
import { Bridge } from '../dist/bridge.js';
import { launchCandidates } from '../dist/launch.js';
import { launchUrl, registerTools } from '../dist/tools.js';

const bin = fileURLToPath(new URL('../bin/openmarkdown-mcp.js', import.meta.url));
const text = result => result.content.map(part => part.text).join('');

async function freePort() {
  const server = createServer();
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  await new Promise(resolve => server.close(resolve));
  return port;
}

function fakeTab(port, answer) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}`, { origin: 'https://atmenterprise.github.io' });
    ws.once('error', reject);
    ws.on('open', () => { ws.send(JSON.stringify({ type: 'hello', protocol: 1, focused: true, visible: true })); setTimeout(() => resolve(ws), 30); });
    ws.on('message', data => {
      const { type, id, method, params } = JSON.parse(data);
      if (type === 'request') ws.send(JSON.stringify({ type: 'response', id, result: answer(method, params) }));
    });
  });
}

test('the stdio CLI lists the tools and routes calls to the browser tab', async t => {
  const port = await freePort();
  const transport = new StdioClientTransport({ command: process.execPath, args: [bin], env: { ...process.env, OPENMARKDOWN_MCP_PORT: String(port) }, stderr: 'pipe' });
  const client = new Client({ name: 'test', version: '1.0.0' });
  await client.connect(transport);
  t.after(() => client.close());

  const { tools } = await client.listTools();
  assert.deepEqual(tools.map(tool => tool.name).sort(), ['get_active_document', 'open_in_editor', 'replace_selection', 'scroll_to_heading', 'update_editor_content']);

  const none = await client.callTool({ name: 'get_active_document', arguments: {} });
  assert.equal(none.isError, true);
  assert.match(text(none), /No openMarkdown editor is connected/);

  let ws;
  for (let i = 0; i < 30 && !ws; i++) ws = await fakeTab(port, (method, params) => ({ method, params })).catch(() => wait(100));
  t.after(() => ws.close());
  const doc = await client.callTool({ name: 'get_active_document', arguments: {} });
  assert.deepEqual(JSON.parse(text(doc)), { method: 'getActiveDocument' });

  const replaced = await client.callTool({ name: 'replace_selection', arguments: { markdown: '**new**', highlightDiff: true } });
  assert.deepEqual(JSON.parse(text(replaced)).params, { mode: 'selection', markdown: '**new**', highlightDiff: true });
  const full = await client.callTool({ name: 'update_editor_content', arguments: { markdown: '# All' } });
  assert.equal(JSON.parse(text(full)).params.mode, 'full');

  const invalid = await client.callTool({ name: 'update_editor_content', arguments: { mode: 'paragraph', markdown: 'x' } });
  assert.equal(invalid.isError, true);
});

async function inMemory(t, { launch, launchTimeoutMs = 2000 } = {}) {
  const port = await freePort();
  const bridge = new Bridge({ port });
  await bridge.start();
  const server = new McpServer({ name: 'openmarkdown', version: '0.0.0' });
  registerTools(server, { bridge, appUrl: 'https://openmarkdown.appsthatmatter.uk/', launch, launchTimeoutMs });
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  await server.connect(serverSide);
  const client = new Client({ name: 'test', version: '1.0.0' });
  await client.connect(clientSide);
  t.after(async () => { await client.close(); await bridge.stop(); });
  return { client, port };
}

test('open_in_editor launches the app when no tab is connected, then opens the Markdown', async t => {
  const launched = [];
  let ws;
  const { client, port } = await inMemory(t, {
    launch: async url => { launched.push(url); ws = await fakeTab(port, (method, params) => ({ fileName: params.title, focused: true })); },
  });
  t.after(() => ws?.close());
  const result = await client.callTool({ name: 'open_in_editor', arguments: { markdown: '# Plan', title: 'Plan.md' } });
  assert.equal(result.isError, undefined);
  assert.deepEqual(launched, [`https://openmarkdown.appsthatmatter.uk/#mcp=${port}`]);
  assert.deepEqual(JSON.parse(text(result)), { fileName: 'Plan.md', focused: true, launched: true });

  const again = await client.callTool({ name: 'open_in_editor', arguments: { markdown: '# Second' } });
  assert.equal(launched.length, 1, 'no second launch while a tab is connected');
  assert.equal(JSON.parse(text(again)).fileName, 'Agent notes.md');
});

test('open_in_editor reads local files and reports bad paths clearly', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'omd-'));
  await writeFile(join(dir, 'notes.md'), '# From disk\n');
  await writeFile(join(dir, 'image.png'), 'x');
  const seen = [];
  let ws;
  const { client, port } = await inMemory(t, { launch: async () => {} });
  ws = await fakeTab(port, (method, params) => { seen.push(params); return { fileName: params.title, focused: true }; });
  t.after(() => ws.close());
  const result = await client.callTool({ name: 'open_in_editor', arguments: { filePath: join(dir, 'notes.md') } });
  assert.equal(JSON.parse(text(result)).fileName, 'notes.md');
  assert.equal(seen[0].markdown, '# From disk\n');
  assert.match(text(await client.callTool({ name: 'open_in_editor', arguments: { filePath: join(dir, 'image.png') } })), /not a Markdown file/);
  assert.match(text(await client.callTool({ name: 'open_in_editor', arguments: { filePath: join(dir, 'missing.md') } })), /File not found/);
  assert.match(text(await client.callTool({ name: 'open_in_editor', arguments: { filePath: join(dir, 'notes.md'), markdown: 'x' } })), /not both/);
});

test('open_in_editor explains a launch that never connects', async t => {
  const { client } = await inMemory(t, { launch: async () => {}, launchTimeoutMs: 200 });
  const result = await client.callTool({ name: 'open_in_editor', arguments: { markdown: '# x' } });
  assert.equal(result.isError, true);
  assert.match(text(result), /did not connect within/);
});

test('launch URLs keep the port in the fragment and pick a browser per platform', () => {
  assert.equal(launchUrl('https://openmarkdown.appsthatmatter.uk/', 45678), 'https://openmarkdown.appsthatmatter.uk/#mcp=45678');
  const url = 'https://x.test/#mcp=1';
  assert.deepEqual(launchCandidates(url, 'darwin', {})[0], { command: 'open', args: ['-na', 'Google Chrome', '--args', `--app=${url}`], waitForExit: true });
  assert.equal(launchCandidates(url, 'linux', {})[0].command, 'google-chrome');
  assert.equal(launchCandidates(url, 'win32', {}).at(-1).command, 'cmd');
  assert.deepEqual(launchCandidates(url, 'linux', { OPENMARKDOWN_BROWSER: '/opt/browser' }), [{ command: '/opt/browser', args: [`--app=${url}`] }]);
});
