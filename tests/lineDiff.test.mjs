import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadModule } from './helpers/loadModule.mjs';

const { diffLines, newHosts } = loadModule('lib/lineDiff.ts');
const show = (a, b) => diffLines(a, b).map(line => ({ same: ' ', add: '+', remove: '-' })[line.type] + line.text).join('|');

test('shows added, removed and kept lines in order', () => {
  assert.equal(show('a\nb\nc', 'a\nx\nc\nd'), ' a|-b|+x| c|+d');
  assert.equal(show('a', 'a'), ' a');
  assert.equal(show('a\na', 'a'), ' a|-a');
});

test('the lines always rebuild both texts, also for very large rewrites', () => {
  const big = seed => Array.from({ length: 2500 }, (_, index) => `${(index * seed) % 97}`).join('\n');
  for (const [a, b] of [['', 'x\ny'], ['q\nw\ne', 'w\nq\ne\n'], [big(3), big(7)]]) {
    const lines = diffLines(a, b);
    assert.equal(lines.filter(line => line.type !== 'add').map(line => line.text).join('\n'), a);
    assert.equal(lines.filter(line => line.type !== 'remove').map(line => line.text).join('\n'), b);
  }
});

test('lists hosts an edit introduces', () => {
  assert.equal(newHosts('see https://a.com/x', '![x](//evil.io/p?q) https://a.com https://B.org').join(), 'evil.io,b.org');
});
