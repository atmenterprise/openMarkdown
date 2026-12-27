import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadModule } from './helpers/loadModule.mjs';

const { guideAt, guides, practiceFolder } = loadModule('content/guides.ts');
const { detectKind } = loadModule('lib/agentDocs.ts');
const { checkDocument } = loadModule('lib/skillChecks.ts');
const { templateIds } = loadModule('content/templates.ts');

/** What the app would report for a practice file, with or without the skill's reference file. */
function look(id, source, folder, fileExists) {
  const name = guides[id].files(folder)[0].path.split('/').at(-1);
  return { source, checks: checkDocument(source, { kind: detectKind({ name, content: source }), folderName: id === 'skill' ? folder : undefined, fileExists: () => fileExists }) };
}

test('there is a lesson for every template, on a file of that kind', () => {
  assert.equal(Object.keys(guides).sort().join(), [...templateIds].sort().join());
  for (const id of templateIds) {
    const [{ path, content }] = guides[id].files(practiceFolder);
    assert.equal(detectKind({ name: path.split('/').at(-1), content }), id);
  }
});

for (const id of templateIds) for (const folder of id === 'skill' ? [practiceFolder, `${practiceFolder}-2`] : [practiceFolder]) {
  test(`${id} lesson in ${folder}: steps start undone and their examples complete them`, () => {
    let source = guides[id].files(folder)[0].content;
    for (const step of guides[id].steps) {
      if (step.anchor) assert.ok(source.includes(step.anchor), `${step.title}: anchor`);
      if (!step.done) continue;
      assert.equal(step.done(look(id, source, folder, false)), false, `${step.title}: starts undone`);
      if (step.example) {
        source = step.example(source, folder);
        assert.equal(step.done(look(id, source, folder, false)), true, `${step.title}: example`);
      } else assert.equal(step.done(look(id, source, folder, true)), true, `${step.title}: file created`);
    }
    assert.equal(look(id, source, folder, true).checks.map(check => check.id).join(), '');
  });
}

test('examples still work after the text they look for was deleted', () => {
  for (const id of ['prompt', 'instructions', 'document']) for (const step of guides[id].steps) {
    if (step.example) assert.equal(step.done(look(id, step.example('# Mine\n', ''), '', true)), true, step.title);
  }
});

test('saved progress is checked before use', () => {
  assert.equal(guideAt(undefined), null);
  assert.equal(guideAt({ guide: 'toString', step: 0 }), null);
  assert.equal(guideAt({ guide: 'skill', step: 99 }).index, guides.skill.steps.length - 1);
  assert.equal(guideAt({ guide: 'skill', step: 'x' }).index, 0);
});
