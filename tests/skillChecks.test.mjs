import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadModule } from './helpers/loadModule.mjs';

const { checkDocument, skillNameProblem, toSkillName } = loadModule('lib/skillChecks.ts');
const description = 'Fills PDF forms. Use when the user mentions PDFs.';
const skill = (fields, body = '# Do it\n') => `---\n${Object.entries(fields).map(([key, value]) => `${key}: ${JSON.stringify(value)}\n`).join('')}---\n${body}`;
const ids = (source, context = {}) => checkDocument(source, { kind: 'skill', ...context }).map(check => check.id).join();

test('a good skill has no problems', () => assert.equal(ids(skill({ name: 'pdf', description }), { folderName: 'pdf' }), ''));

test('names follow the specification', () => {
  for (const name of ['', 'PDF', 'a b', '-a', 'a-', 'a--b', 'a'.repeat(65), 'café']) assert.ok(skillNameProblem(name), name);
  for (const name of ['a', 'pdf-forms', '2fa', 'a'.repeat(64)]) assert.equal(skillNameProblem(name), null, name);
  assert.equal(toSkillName('  Café & PDF--Forms! '), 'cafe-pdf-forms');
  assert.equal(skillNameProblem(toSkillName('x'.repeat(63) + ' y')), null);
});

test('reports each metadata problem', () => {
  assert.equal(ids(skill({ description })), 'name-missing');
  assert.equal(ids(skill({ name: 7, description })), 'name-text');
  assert.equal(ids(skill({ name: 'My PDF', description })), 'name-format');
  assert.equal(ids(skill({ name: 'pdf', description }), { folderName: 'forms' }), 'name-folder');
  assert.equal(ids(skill({ name: 'claude-pdf', description })), 'name-reserved');
  assert.equal(ids(skill({ name: 'pdf', description: ' ' })), 'description-missing');
  assert.equal(ids(skill({ name: 'pdf', description: description + 'x'.repeat(1024) })), 'description-length');
  assert.equal(ids(skill({ name: 'pdf', description: 'Fills PDF forms.' })), 'description-when');
  assert.equal(ids(skill({ name: 'pdf', description: 'I can fill forms when asked.' })), 'description-person');
  assert.equal(ids(skill({ name: 'pdf', description: 'Fills forms. Use when the user says "fix my form".' })), '');
  assert.equal(ids(skill({ name: 'pdf', description: `${description} <b>x</b>` })), 'description-xml');
  assert.equal(ids(skill({ name: 'pdf', description, compatibility: 'x'.repeat(501) })), 'compatibility-length');
  assert.equal(ids('---\nname: a: b: c\n---\nBody'), 'yaml');
  assert.equal(ids('# No details'), 'name-missing,description-missing');
});

test('fixes repair the name', () => {
  const source = skill({ name: 'My PDF', description });
  const { fix } = checkDocument(source, { kind: 'skill' })[0];
  assert.equal(ids(source.slice(0, fix.edit.start) + fix.edit.text + source.slice(fix.edit.end)), '');
});

test('reports body and file problems', () => {
  const fields = { name: 'pdf', description };
  assert.equal(ids(skill(fields, '')), 'body-empty');
  assert.equal(ids(skill(fields, 'x\n'.repeat(501))), 'body-length');
  assert.equal(ids(skill(fields, 'x\n'.repeat(500))), '');
  assert.equal(ids(skill(fields, 'Run `scripts\\go.py`.')), 'windows-path');
  const source = skill(fields, '[a](references/a.md) and `scripts/b.py`');
  const checks = checkDocument(source, { kind: 'skill', fileExists: () => false });
  assert.deepEqual(checks.map(check => [check.severity, check.missingFile]).join(' '), 'error,references/a.md warning,scripts/b.py');
  assert.equal(ids(source, { fileExists: () => undefined }), '', 'unknown files are not reported');
  assert.equal(ids(source, { fileExists: () => true, readFile: () => '[deep](deep.md)' }), 'nested:references/a.md');
});

test('other documents are not held to skill rules', () => {
  assert.equal(ids('# Notes', { kind: 'document' }), '');
  assert.equal(ids('Hello {{name}}', { kind: 'prompt' }), '');
  assert.equal(ids(skill({ name: 'reviewer', description }), { kind: 'subagent', folderName: 'agents' }), '');
});
