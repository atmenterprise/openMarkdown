import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadModule } from './helpers/loadModule.mjs';

const { diffText, mapOffset } = loadModule('lib/markdownEditing.ts');
const apply = (text, edit) => text.slice(0, edit.start) + edit.text + text.slice(edit.end);

test('diffText produces the smallest replacement', () => {
  assert.equal(diffText('same', 'same'), null);
  const edit = diffText('# Title\nbody\n', '# Title\nbody\ntest\n');
  assert.deepEqual([edit.start, edit.end, edit.text], [13, 13, 'test\n']);
  for (const [a, b] of [['abc', ''], ['', 'abc'], ['aXc', 'aYc'], ['aaaa', 'aa'], ['😀a', '😃a'], ['a😀', 'a😃']]) {
    assert.equal(apply(a, diffText(a, b)), b);
  }
  const emoji = diffText('😀', '😃');
  assert.deepEqual([emoji.start, emoji.end], [0, 2], 'surrogate pairs are replaced whole');
});

test('mapOffset keeps the caret on the same text', () => {
  const edit = diffText('hello world', 'hello brave world');
  assert.equal(mapOffset(2, edit), 2, 'before the change');
  assert.equal(mapOffset(11, edit), 17, 'after the change');
  const removal = diffText('one two three', 'one three');
  assert.deepEqual([removal.start, removal.end], [5, 9]);
  assert.equal(mapOffset(7, removal), 5, 'inside a removed range clamps to its start');
});
