import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadModule } from './helpers/loadModule.mjs';

const { listHeadings, findHeading } = loadModule('lib/markdownOutline.ts');

const doc = `# Release *plan*

Intro

## Setup ##
\`\`\`md
# not a heading
\`\`\`
Install guide
=============

- item
---

## Setup
`;

test('lists ATX and setext headings outside code fences with lines and offsets', () => {
  const headings = listHeadings(doc);
  assert.deepEqual(JSON.parse(JSON.stringify(headings.map(({ text, level, line }) => [text, level, line]))), [
    ['Release *plan*', 1, 1], ['Setup', 2, 5], ['Install guide', 1, 9], ['Setup', 2, 15],
  ]);
  assert.equal(doc.slice(headings[1].offset).split('\n')[0], '## Setup ##');
});

test('findHeading prefers exact, then prefix, then substring matches and counts repeats', () => {
  const headings = listHeadings(doc);
  assert.equal(findHeading(headings, 'release plan').heading.line, 1, 'formatting and case are ignored');
  assert.equal(findHeading(headings, '## install').heading.line, 9, 'leading # and prefix');
  assert.equal(findHeading(headings, 'guide').heading.line, 9, 'substring');
  assert.equal(findHeading(headings, 'Setup').occurrence, 0);
  assert.equal(findHeading(headings, 'nothing like this'), null);
});
