import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setTimeout as wait } from 'node:timers/promises';
import { loadModule } from './helpers/loadModule.mjs';

/** An in-memory file whose handle behaves like a FileSystemFileHandle. */
function fakeDisk(content) {
  const disk = { content, modified: 1, reads: 0, getFileDelay: null, missing: false };
  disk.handle = {
    kind: 'file',
    name: 'notes.md',
    async getFile() {
      if (disk.missing) throw new DOMException('Gone', 'NotFoundError');
      const snapshot = { content: disk.content, modified: disk.modified };
      if (disk.getFileDelay) await disk.getFileDelay;
      disk.reads++;
      return { lastModified: snapshot.modified, text: async () => snapshot.content };
    },
    async createWritable() {
      let buffer = '';
      return { async write(value) { buffer = value; }, async close() { disk.content = buffer; disk.modified++; }, async abort() {} };
    },
  };
  disk.edit = value => { disk.content = value; disk.modified++; };
  return disk;
}

function fakePage() {
  const listeners = { document: new Map(), window: new Map() };
  const target = kind => ({
    addEventListener: (type, fn) => listeners[kind].set(type, fn),
    removeEventListener: (type, fn) => { if (listeners[kind].get(type) === fn) listeners[kind].delete(type); },
  });
  const document = { visibilityState: 'visible', ...target('document') };
  return { document, window: target('window'), listeners };
}

const sync = (page = fakePage()) => loadModule('lib/fileSync.ts', page);

test('reports external edits once and ignores touches that keep the same text', async () => {
  const { createFileLink, readExternalChange } = sync();
  const disk = fakeDisk('# One');
  const link = createFileLink(disk.handle, disk.modified, disk.content);
  assert.equal(await readExternalChange(link), null);
  disk.edit('# Two');
  assert.equal(await readExternalChange(link), '# Two');
  assert.equal(await readExternalChange(link), null, 'the same change is not reported twice');
  disk.edit('# Two');
  assert.equal(await readExternalChange(link), null, 'a newer timestamp with identical text is skipped');
});

test('the app’s own saves never look like external changes', async () => {
  const { createFileLink, readExternalChange, writeLinkedFile } = sync();
  const disk = fakeDisk('draft');
  const link = createFileLink(disk.handle, disk.modified, disk.content);
  await writeLinkedFile(link, 'saved by app');
  assert.equal(disk.content, 'saved by app');
  assert.equal(await readExternalChange(link), null, 'blocked by the cooldown');
  link.cooldownUntil = 0;
  assert.equal(await readExternalChange(link), null, 'metadata was updated by the save');
  disk.edit('saved by terminal');
  assert.equal(await readExternalChange(link), 'saved by terminal');
});

test('a check that overlaps a save discards what it read', async () => {
  const { createFileLink, readExternalChange, writeLinkedFile } = sync();
  const disk = fakeDisk('v1');
  const link = createFileLink(disk.handle, 0, 'v1'); // stale timestamp forces the check to read the file
  let release;
  disk.getFileDelay = new Promise(resolve => { release = resolve; });
  const check = readExternalChange(link);
  disk.getFileDelay = null;
  await writeLinkedFile(link, 'v2');
  release();
  assert.equal(await check, null);
  assert.equal(link.lastKnownContent, 'v2');
});

test('watchFile polls while visible, checks on focus, pauses when hidden and cleans up', async () => {
  const page = fakePage();
  const { createFileLink, watchFile } = sync(page);
  const disk = fakeDisk('start');
  const changes = [];
  const stop = watchFile(createFileLink(disk.handle, disk.modified, disk.content), {
    onChange: content => changes.push(content), onUnavailable: () => assert.fail('file is available'), interval: 20,
  });
  disk.edit('polled');
  await wait(60);
  assert.deepEqual(changes, ['polled']);

  page.document.visibilityState = 'hidden';
  page.listeners.document.get('visibilitychange')();
  const readsWhileHidden = disk.reads;
  disk.edit('while hidden');
  await wait(60);
  assert.equal(disk.reads, readsWhileHidden, 'no polling while the tab is hidden');

  page.document.visibilityState = 'visible';
  page.listeners.window.get('focus')();
  await wait(5);
  assert.deepEqual(changes, ['polled', 'while hidden'], 'focus checks immediately');

  stop();
  assert.equal(page.listeners.document.size + page.listeners.window.size, 0);
  const readsAfterStop = disk.reads;
  await wait(50);
  assert.equal(disk.reads, readsAfterStop);
});

test('a briefly missing file (atomic save) is tolerated, a removed one is reported', async () => {
  const { createFileLink, watchFile } = sync();
  const disk = fakeDisk('start');
  let unavailable = 0;
  const changes = [];
  const stop = watchFile(createFileLink(disk.handle, disk.modified, disk.content), {
    onChange: content => changes.push(content), onUnavailable: () => unavailable++, interval: 10,
  });
  disk.missing = true;
  await wait(25);
  disk.missing = false;
  disk.edit('renamed into place');
  await wait(25);
  assert.deepEqual(changes, ['renamed into place']);
  assert.equal(unavailable, 0);
  disk.missing = true;
  await wait(120);
  assert.equal(unavailable, 1);
  stop();
});

test('findLinkedTab finds the tab already linked to the same file', async () => {
  const { createFileLink, findLinkedTab } = await sync();
  const handle = name => ({ name, isSameEntry: async other => other.name === name });
  const links = { a: createFileLink(handle('a.md'), 1, ''), b: createFileLink(handle('b.md'), 1, '') };
  assert.equal(await findLinkedTab(links, handle('b.md')), 'b');
  assert.equal(await findLinkedTab(links, handle('c.md')), undefined);
  const broken = { x: createFileLink({ isSameEntry: async () => { throw new Error('gone'); } }, 1, '') };
  assert.equal(await findLinkedTab(broken, handle('a.md')), undefined);
});

test('findUnlinkedCopy reuses a restored tab only when its name and text match and it has no link', async () => {
  const { createFileLink, findUnlinkedCopy } = await sync();
  const tabs = [
    { id: 'linked', name: 'README.md', content: 'hi', isDirty: false },
    { id: 'edited', name: 'README.md', content: 'hi there', isDirty: true },
    { id: 'restored', name: 'README.md', content: 'hi', isDirty: false },
  ];
  const links = { linked: createFileLink({}, 1, 'hi') };
  assert.equal(findUnlinkedCopy(tabs, links, 'README.md', 'hi'), 'restored');
  assert.equal(findUnlinkedCopy(tabs, links, 'OTHER.md', 'hi'), undefined);
  assert.equal(findUnlinkedCopy(tabs, links, 'README.md', 'changed'), undefined);
});
