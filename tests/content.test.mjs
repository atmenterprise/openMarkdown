import assert from 'node:assert/strict';
import test from 'node:test';
import { loadModule } from './helpers/loadModule.mjs';

const { templates, templateIds } = await loadModule('content/templates.ts');
const { assistRequest, cleanReplacement, testSystemPrompt } = await loadModule('content/assistPrompts.ts');
const { checkDocument } = await loadModule('lib/skillChecks.ts');
const { detectKind } = await loadModule('lib/agentDocs.ts');

const input = { name: 'pdf-forms', description: 'Fills in PDF forms: quickly. Use when the user asks to complete a form.', references: true, scripts: true };

test('every template is recognised as its own kind and starts without problems', () => {
  for (const id of templateIds) {
    const name = templates[id].naming === 'fixed' ? templates[id].namePlaceholder : input.name;
    const files = templates[id].files({ ...input, name });
    const [{ path, content }] = files;
    const kind = detectKind({ name: path.split('/').at(-1), path: id === 'subagent' ? `agents/${path}` : path, content });
    assert.equal(kind, id);
    const paths = files.map(file => file.path);
    const checks = checkDocument(content, { kind, folderName: id === 'skill' ? input.name : undefined, fileExists: file => paths.includes(`${input.name}/${file}`) });
    assert.deepEqual([...checks], [], id);
  }
});

test('a skill only mentions the folders it was created with', () => {
  const files = templates.skill.files({ ...input, references: false, scripts: false });
  assert.equal(files.length, 1);
  assert.doesNotMatch(files[0].content, /references\/|scripts\//);
});

test('unwraps a fenced reply but keeps fences that belong to the text', () => {
  assert.equal(cleanReplacement('```markdown\n# Hi\n\n```js\nx\n```\n```', '# Old\n'), '# Hi\n\n```js\nx\n```\n');
  assert.equal(cleanReplacement('```js\nx\n```', '```js\ny\n```\n'), '```js\nx\n```\n');
  assert.equal(cleanReplacement('Intro\n```js\nx\n```', 'Old'), 'Intro\n```js\nx\n```');
});

test('keeps the line breaks around the replaced text', () => {
  assert.equal(cleanReplacement('\nnew text\n\n', '\n\nold\n'), '\n\nnew text\n');
  assert.equal(cleanReplacement('new\r\ntext', 'old'), 'new\ntext');
  assert.equal(cleanReplacement('# New', ''), '# New\n');
});

test('requests say what is replaced and carry the instruction', () => {
  const base = { kind: 'skill', name: 'a"b/SKILL.md', source: 'text', instruction: ' be brief ' };
  assert.equal(assistRequest({ ...base, action: 'review' }).target, 'review');
  const selected = assistRequest({ ...base, action: 'improve', selection: 'part' });
  assert.equal(selected.target, 'selection');
  assert.match(selected.message, /<selection>\npart\n<\/selection>[\s\S]*Also: be brief$/);
  assert.match(selected.message, /name="ab\/SKILL.md"/);
  assert.match(assistRequest({ ...base, action: 'custom' }).message, /\n\nbe brief$/);
});

test('a skill test includes the chosen files and rules out made-up tool output', () => {
  const prompt = testSystemPrompt('skill', 'Body', [{ path: 'references/a.md', content: 'Rules' }]);
  assert.match(prompt, /<file path="references\/a.md">\nRules\n<\/file>/);
  assert.match(prompt, /no tools/);
  assert.equal(testSystemPrompt('prompt', ' Body ', []), 'Body');
});
