import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadModule } from './helpers/loadModule.mjs';

const load = (window = {}) => loadModule('lib/folderTree.ts', { window });

/** A fake FileSystemDirectoryHandle built from a nested object: strings are files, objects are folders. */
function fakeDirectory(name, contents) {
  return {
    kind: 'directory',
    name,
    async *values() {
      for (const [child, value] of Object.entries(contents)) {
        if (value === null) throw new DOMException('Denied', 'NotAllowedError');
        yield typeof value === 'string' ? { kind: 'file', name: child } : fakeDirectory(child, value);
      }
    },
  };
}

/** Names and openable flags of a tree, for compact assertions. */
function outline(node) {
  if (node.kind === 'file') return node.openable ? node.name : `(${node.name})`;
  return { [node.name]: node.children.map(outline) };
}

test('recognises Markdown and text files', () => {
  const { isOpenableFile } = load();
  assert.equal(isOpenableFile('README.md'), true);
  assert.equal(isOpenableFile('notes.MARKDOWN'), true);
  assert.equal(isOpenableFile('notes.txt'), true);
  assert.equal(isOpenableFile('image.png'), false);
  assert.equal(isOpenableFile('md'), false);
});

test('reads nested folders, sorts folders first in natural order and skips ignored entries', async () => {
  const { readDirectory } = load();
  const handle = fakeDirectory('docs', {
    '10-end.md': '', '2-start.md': '', 'logo.png': '', '.DS_Store': '',
    guides: { 'setup.md': '', deep: { 'api.markdown': '' } },
    assets: {}, '.git': { HEAD: '' }, node_modules: { 'pkg.md': '' },
  });
  const tree = await readDirectory(handle);
  assert.deepEqual(JSON.parse(JSON.stringify(outline(tree.root))), {
    docs: [{ assets: [] }, { guides: [{ deep: ['api.markdown'] }, 'setup.md'] }, '2-start.md', '10-end.md', '(logo.png)'],
  });
  assert.equal(tree.truncated, false);
  assert.equal(tree.openableCount, 4);
  assert.equal(tree.handle, handle);
  const setup = tree.root.children[1].children[1];
  assert.equal(setup.path, 'docs/guides/setup.md');
  assert.equal(setup.handle.name, 'setup.md');
});

test('stops at the entry limit and reports truncation', async () => {
  const { readDirectory } = load();
  const tree = await readDirectory(fakeDirectory('big', { 'a.md': '', 'b.md': '', sub: { 'c.md': '' }, 'd.md': '' }), 3);
  assert.equal(tree.truncated, true);
  const count = node => node.kind === 'file' ? 1 : 1 + node.children.reduce((sum, child) => sum + count(child), 0);
  assert.equal(count(tree.root) - 1, 3);
});

test('lists an unreadable sub-folder as empty instead of failing', async () => {
  const { readDirectory } = load();
  const tree = await readDirectory(fakeDirectory('root', { 'ok.md': '', locked: { 'first.md': '', bad: null } }));
  assert.deepEqual(JSON.parse(JSON.stringify(outline(tree.root))), { root: [{ locked: ['first.md'] }, 'ok.md'] });
});

test('builds a tree from webkitdirectory files', () => {
  const { treeFromFiles } = load();
  const file = path => ({ name: path.split('/').pop(), webkitRelativePath: path });
  const files = ['notes/b.md', 'notes/a/x.md', 'notes/a/y.pdf', 'notes/.git/config', 'notes/a/b/c/deep.md'].map(file);
  const tree = treeFromFiles(files);
  assert.deepEqual(JSON.parse(JSON.stringify(outline(tree.root))), {
    notes: [{ a: [{ b: [{ c: ['deep.md'] }] }, 'x.md', '(y.pdf)'] }, 'b.md'],
  });
  assert.equal(tree.handle, undefined);
  assert.equal(tree.openableCount, 3);
  assert.equal(tree.root.children[0].children[1].file, files[1]);
  assert.equal(treeFromFiles([{ name: 'loose.md', webkitRelativePath: '' }]), null);
  assert.equal(treeFromFiles([]), null);
});

test('keeps directory handles, finds entries and suggests where a new skill goes', async () => {
  const { readDirectory, findEntry, listFiles, skillsDirectory } = load();
  const { root } = await readDirectory(fakeDirectory('repo', { docs: { 'a.md': '' }, '.claude': { skills: { pdf: { 'SKILL.md': '' } } } }));
  assert.equal(findEntry(root, 'repo/docs').handle.name, 'docs');
  assert.equal(findEntry(root, 'repo/docs/a.md').name, 'a.md');
  assert.equal(findEntry(root, 'repo/nope'), undefined);
  assert.equal(listFiles(root).length, 2);
  assert.equal(skillsDirectory(root).path, 'repo/.claude/skills');
  assert.equal(skillsDirectory((await readDirectory(fakeDirectory('repo', { skills: {} }))).root).path, 'repo/skills');
  assert.equal(skillsDirectory((await readDirectory(fakeDirectory('repo', { docs: {} }))).root).path, 'repo');
});

test('pickFolder falls back, cancels quietly and asks for write access', async () => {
  assert.equal(await load({}).pickFolder(), null, 'unsupported');
  const cancelled = load({ showDirectoryPicker: async () => { throw new DOMException('Cancelled', 'AbortError'); } });
  assert.equal(await cancelled.pickFolder(), undefined);
  let options;
  const handle = { name: 'docs' };
  const picked = load({ showDirectoryPicker: async value => { options = value; return handle; } });
  assert.equal(await picked.pickFolder(), handle);
  assert.equal(options.mode, 'readwrite');
});
