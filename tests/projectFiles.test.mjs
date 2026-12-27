import assert from 'node:assert/strict';
import { test } from 'node:test';
import { strFromU8, unzipSync } from 'fflate';
import { loadModule } from './helpers/loadModule.mjs';

const api = loadModule('lib/projectFiles.ts', { Error, Blob });

/** An in-memory FileSystemDirectoryHandle over a nested object. */
function directory(contents, permission = 'granted') {
  const missing = () => { throw new DOMException('Missing', 'NotFoundError'); };
  const mismatch = () => { throw new DOMException('Mismatch', 'TypeMismatchError'); };
  return {
    requestPermission: async () => permission,
    async getDirectoryHandle(name, { create } = {}) {
      if (!(name in contents)) contents[name] = create ? {} : missing();
      return typeof contents[name] === 'string' ? mismatch() : directory(contents[name]);
    },
    async getFileHandle(name, { create } = {}) {
      if (!(name in contents)) contents[name] = create ? '' : missing();
      if (typeof contents[name] !== 'string') mismatch();
      return { name, createWritable: async () => ({ write: async text => { contents[name] = text; }, close: async () => {} }) };
    },
  };
}
const files = [{ path: 'pdf/SKILL.md', content: 'A' }, { path: 'pdf/references/r.md', content: 'B' }];

test('creates nested files', async () => {
  const disk = { 'other.md': 'keep' };
  const created = await api.createFiles(directory(disk), files);
  assert.deepEqual(disk, { 'other.md': 'keep', pdf: { 'SKILL.md': 'A', references: { 'r.md': 'B' } } });
  assert.equal(created[0].handle.name, 'SKILL.md');
});

test('writes nothing when any file, or a file in place of a folder, exists', async () => {
  for (const disk of [{ pdf: { references: { 'r.md': 'mine' } } }, { pdf: 'mine' }]) {
    const before = structuredClone(disk);
    await assert.rejects(api.createFiles(directory(disk), files), { name: 'FileExistsError' });
    assert.deepEqual(disk, before);
  }
});

test('refuses unsafe paths and missing permission', async () => {
  for (const path of ['../x.md', 'a//b.md', '/x.md', 'a/..', 'a\\b.md', 'x.md ']) {
    await assert.rejects(api.createFiles(directory({}), [{ path, content: '' }]), /not a usable/, path);
  }
  await assert.rejects(api.createFiles(directory({}, 'denied'), files), { name: 'NotAllowedError' });
});

test('packs a project as a ZIP', async () => {
  const zip = unzipSync(new Uint8Array(await (await api.zipFiles([{ path: 'pdf/SKILL.md', content: 'héllo' }])).arrayBuffer()));
  assert.deepEqual(Object.keys(zip), ['pdf/SKILL.md']);
  assert.equal(strFromU8(zip['pdf/SKILL.md']), 'héllo');
});
