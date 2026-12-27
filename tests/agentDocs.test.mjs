import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadModule } from './helpers/loadModule.mjs';

const docs = loadModule('lib/agentDocs.ts');
const plain = value => JSON.parse(JSON.stringify(value));

test('detects the kind of agent file', () => {
  const kind = (name, path, content = '') => docs.detectKind({ name, path, content });
  assert.equal(kind('SKILL.md'), 'skill');
  assert.equal(kind('CLAUDE.md'), 'instructions');
  assert.equal(kind('AGENTS.md'), 'instructions');
  assert.equal(kind('triage.prompt.md'), 'prompt');
  assert.equal(kind('system-prompt.txt'), 'prompt');
  assert.equal(kind('summary.txt', 'repo/prompts/summary.txt'), 'prompt');
  const agent = '---\nname: a\ndescription: b\n---\n';
  assert.equal(kind('a.md', 'repo/.claude/agents/a.md', agent), 'subagent');
  assert.equal(kind('a.md', 'a.md', agent.replace('b\n', 'b\nmodel: inherit\n')), 'subagent');
  assert.equal(kind('a.md', 'a.md', agent), 'document');
  assert.equal(kind('README.md'), 'document');
});

test('labels same-named files by folder', () => {
  assert.equal(docs.documentLabel({ name: 'SKILL.md', path: 'skills/pdf/SKILL.md' }), 'pdf/SKILL.md');
  assert.equal(docs.documentLabel({ name: 'SKILL.md' }), 'SKILL.md');
  assert.equal(docs.documentLabel({ name: 'notes.md', path: 'a/notes.md' }), 'notes.md');
});

test('finds and fills variables in one pass', () => {
  const text = 'Hi {{name}}, {{ topic }} and {{name}}. {{ 1bad }}';
  assert.deepEqual(plain(docs.findVariables(text)), ['name', 'topic']);
  assert.equal(docs.fillVariables(text, { name: '{{topic}} $&' }), 'Hi {{topic}} $&, {{ topic }} and {{topic}} $&. {{ 1bad }}');
  assert.equal(docs.fillVariables('{{toString}}', {}), '{{toString}}');
});

test('finds relative files, ignoring web links, anchors, frontmatter and code', () => {
  const source = '---\nname: x\ndescription: "[a](front.md)"\n---\nSee [g](references/g.md#part "T"), [w](https://x.io/a.md), [h](#top), [s](<my file.md>), `[c](code.md)`.\n'
    + 'Run `scripts/run.py`.\n```\n[f](fenced.md)\n```\n[g2](./references/g.md) [e](a%20b.md)\n';
  const found = plain(docs.findFileReferences(source));
  assert.deepEqual(found.map(item => [item.path, item.link]), [['references/g.md', true], ['my file.md', true], ['scripts/run.py', false], ['a b.md', true]]);
  assert.ok(source.slice(found[0].offset).startsWith('references/g.md'));
});

test('resolves paths without leaving the opened folder', () => {
  assert.equal(docs.resolvePath('repo/a', '../b/./c.md'), 'repo/b/c.md');
  assert.equal(docs.resolvePath('repo', '../x.md'), null);
});
