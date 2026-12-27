import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadModule } from './helpers/loadModule.mjs';

const { readFrontmatter, documentBody, setFrontmatterField } = loadModule('lib/frontmatter.ts');
const set = (source, key, value, options) => {
  const edit = setFrontmatterField(source, key, value, options);
  return edit && source.slice(0, edit.start) + edit.text + source.slice(edit.end);
};

test('reads fields, their positions and the body', () => {
  const source = '---\nname: pdf\ndescription: >-\n  Fills forms.\n  Use when asked.\n---\n# Hi\n';
  const front = readFrontmatter(source);
  assert.equal(front.data.name, 'pdf');
  assert.equal(front.data.description, 'Fills forms. Use when asked.');
  assert.equal(source.slice(front.ranges.name.start, front.ranges.name.end), 'pdf');
  assert.equal(documentBody(source), '# Hi\n');
});

test('a thematic break, prose or an unclosed block is not frontmatter', () => {
  for (const source of ['# Title\n', '---\nJust prose\n---\nmore', '---\nname: x\n', 'a\n---\nname: x\n---\n']) {
    assert.equal(readFrontmatter(source), null);
    assert.equal(documentBody(source), source);
  }
});

test('reports broken YAML with a position and refuses to edit it', () => {
  const source = '---\nname: a\ndescription: Use: when: asked\n---\nBody';
  const front = readFrontmatter(source);
  assert.equal(front.data, null);
  assert.ok(front.error.offset >= source.indexOf('description'));
  assert.equal(documentBody(source), 'Body');
  assert.equal(setFrontmatterField(source, 'name', 'b'), null);
});

test('changes one value and leaves comments, order, quoting and CRLF alone', () => {
  const source = '---\r\n# keep\r\nname: old # why\r\nmetadata:\r\n  version: "1.0"\r\ndescription: "Text"\r\n---\r\nBody\r\n';
  assert.equal(set(source, 'name', 'new'), source.replace('old', 'new'));
  const described = set(source, 'description', 'Does: things # well');
  assert.equal(readFrontmatter(described).data.description, 'Does: things # well');
  assert.ok(described.startsWith(source.slice(0, source.indexOf('"Text"'))));
  assert.ok(described.endsWith('\r\n---\r\nBody\r\n'));
});

test('replaces folded text without joining the next key', () => {
  const source = '---\ndescription: >\n  One\n  two\nname: x\n---\n';
  const next = set(source, 'description', 'Three');
  assert.equal(next, '---\ndescription: Three\nname: x\n---\n');
});

test('fills empty values, adds missing keys and creates the block', () => {
  assert.equal(set('---\nname:\n---\n', 'name', 'x'), '---\nname: x\n---\n');
  assert.equal(readFrontmatter(set('---\nname: # todo\n---\n', 'name', 'x')).data.name, 'x');
  assert.equal(set('---\nname: x\n---\nB', 'license', 'MIT'), '---\nname: x\nlicense: MIT\n---\nB');
  assert.equal(set('---\n---\nB', 'name', 'x'), '---\nname: x\n---\nB');
  assert.equal(set('# Hi', 'name', 'x'), '---\nname: x\n---\n\n# Hi');
});

test('quotes values YAML would read as something else', () => {
  for (const value of ['yes', '1.0', 'null', '- a', '# b', 'a: b', '"q"', "it's", '---', '{x}', 'line\nbreak', ' pad ', '@at', '*star']) {
    assert.equal(readFrontmatter(set('---\nname: x\n---\n', 'name', value)).data.name, value, value);
  }
});

test('removes emptied optional fields and leaves lists to the text editor', () => {
  assert.equal(set('---\nname: x\nlicense: MIT # c\n---\n', 'license', '', { removeEmpty: true }), '---\nname: x\n---\n');
  assert.equal(set('---\nlicense: >\n  long\n  text\nname: x\n---\n', 'license', '', { removeEmpty: true }), '---\nname: x\n---\n');
  assert.equal(set('---\nallowed-tools:\n  - Read\n---\n', 'allowed-tools', 'Bash'), null);
  assert.equal(set('---\nname: x\n---\n', 'name', 'x'), null, 'no change');
});
