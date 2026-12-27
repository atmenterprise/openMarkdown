/** The interactive guide: one short lesson per kind of file, worked through in a real practice document. */
import { findVariables } from '../lib/agentDocs';
import { setFrontmatterField } from '../lib/frontmatter';
import type { ProjectFile } from '../lib/projectFiles';
import type { Check } from '../lib/skillChecks';
import type { TemplateId } from './templates';
import type { GuideProgress } from '../types';

type StepState = { source: string; checks: readonly Check[] };
export type GuideStep = {
  title: string;
  text: string;
  /** Text in the practice document that the step is about, for "Show me where". */
  anchor?: string;
  /** Agent tools tab the step uses. */
  tool?: 'check' | 'assist' | 'test';
  /** Whether the user has done it. Steps without this only explain something. */
  done?: (state: StepState) => boolean;
  /** The document with this step done, for "Do it for me". */
  example?: (source: string, folderName: string) => string;
};
export type Guide = {
  summary: string;
  /** Files the lesson works on; `folder` names the skill's folder and is ignored by single files. */
  files: (folder: string) => ProjectFile[];
  steps: GuideStep[];
};

export const practiceFolder = 'release-notes';

const setField = (source: string, key: string, value: string) => {
  const edit = setFrontmatterField(source, key, value);
  return edit ? source.slice(0, edit.start) + edit.text + source.slice(edit.end) : source;
};
const without = (checks: readonly Check[], prefix: string) => !checks.some(check => check.id === 'yaml' || check.id.startsWith(prefix));
const heading = (title: string) => new RegExp(`^## ${title}[ \\t]*$`, 'm');
/** Whether a `## title` section exists and has text in it. */
const hasSection = (source: string, title: string) => {
  const match = heading(title).exec(source);
  return Boolean(match && source.slice(match.index + match[0].length).split(/^#{1,2} /m)[0].trim());
};
const fillSection = (source: string, title: string, text: string) => heading(title).test(source)
  ? source.replace(heading(title), () => `## ${title}\n\n${text}`)
  : `${source.trimEnd()}\n\n## ${title}\n\n${text}\n`;

const folderTitle = (folder: string) => folder.split('-').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');

export const guides: Record<TemplateId, Guide> = {
  skill: {
    summary: 'Repair a skill until every check passes, then try it.',
    files: folder => [{ path: `${folder}/SKILL.md`, content: `---
name: ${folderTitle(folder)}
description: I can help you with release notes.
---

# Release notes

## Steps

1. Read the list of changes the user gives you.
2. Group them under Added, Changed and Fixed.
3. Write one plain sentence for each change.

## Rules

- Leave out changes that users will not notice.

## More detail

Read [the style guide](references/style.md) before you write.
` }],
    steps: [
      { title: 'Meet your practice skill', text: 'A skill teaches an agent one task. It is a folder with a SKILL.md file: a name and description at the top, instructions below. This one has mistakes for you to fix.' },
      { title: 'Fix the name', text: 'A skill’s name uses lowercase letters, numbers and hyphens, and matches its folder. Open Check and use the suggested fix, or edit the name above the editor.', tool: 'check', anchor: 'name:',
        done: ({ checks }) => without(checks, 'name-'), example: (source, folder) => setField(source, 'name', folder) },
      { title: 'Say when to use it', text: 'Agents choose a skill by its description alone. Say what it does and when to use it, in the third person, with words a user would type.', tool: 'check', anchor: 'description:',
        done: ({ checks }) => without(checks, 'description-'),
        example: source => setField(source, 'description', 'Turns a list of code changes into release notes. Use when the user asks for release notes, a changelog or a summary of what changed.') },
      { title: 'Say what to do when something is missing', text: 'Agents guess when a skill is silent. Add a section called “## If something is missing” that says what to do instead.', anchor: '## Rules',
        done: ({ source }) => hasSection(source, 'If something is missing'),
        example: source => fillSection(source, 'If something is missing', 'If it is unclear what a change does for users, list it under “Needs an answer” with one question. Do not guess.') },
      { title: 'Add the missing file', text: 'Long detail belongs in references/, where agents read it only when needed. This skill links to a file that does not exist yet: in Check, press “Create file”. Then write a line in it and come back.', tool: 'check', anchor: 'references/style.md',
        done: ({ checks }) => without(checks, 'missing:') },
      { title: 'Try it on a request', text: 'Open Test and type something a user would ask, such as “Write release notes: added dark mode, fixed login crash”. This needs a connected model, so you can also skip it.', tool: 'test' },
      { title: 'Keep a skill', text: 'A draft lives in this browser. Its section in the sidebar can download it as a ZIP or, in Chrome and Edge, save it to a folder. Agents such as Claude Code look for skills in a folder like .claude/skills.' },
    ],
  },
  prompt: {
    summary: 'Turn a one-off prompt into one you can reuse and test.',
    files: () => [{ path: 'answer-customer.prompt.md', content: `You write replies for a customer support team.

The customer is Dana from Acme.

## Message

<message>
{{message}}
</message>

## What to do

1. Work out what the customer needs.
2. Answer using only the facts in the message.

## Reply format
` }],
    steps: [
      { title: 'Meet your practice prompt', text: 'A reusable prompt keeps the instructions fixed and marks what changes with variables, written like {{message}}. This one was written for a single customer.' },
      { title: 'Replace a fixed detail with a variable', text: 'Dana from Acme will not be the customer every time. Replace the name with a variable such as {{customer}}.', anchor: 'Dana from Acme',
        done: ({ source }) => !/Dana|Acme/.test(source) && findVariables(source).some(name => name !== 'message'), example: source => source.includes('Dana from Acme') ? source.replace('Dana from Acme', '{{customer}}') : `${source.replace(/Dana|Acme/g, '').trimEnd()}\n\nCustomer: {{customer}}\n` },
      { title: 'Describe the reply you want', text: 'Without a format, every answer looks different. Under “Reply format”, say how long the reply is, its tone and what to leave out.', anchor: '## Reply format',
        done: ({ source }) => hasSection(source, 'Reply format'), example: source => fillSection(source, 'Reply format', 'Reply with the message only: at most 120 words, friendly and plain, with no subject line.') },
      { title: 'Say what to do when facts are missing', text: 'Models fill gaps with guesses. Add a section called “## If something is missing” that tells the model to ask instead.', anchor: '## What to do',
        done: ({ source }) => hasSection(source, 'If something is missing'), example: source => fillSection(source, 'If something is missing', 'Say which detail you need and ask for it. Do not invent policies, prices or dates.') },
      { title: 'Fill it in and test it', text: 'Open Test: each variable has its own box. Fill them in and read the reply, then change one thing and compare. This needs a connected model, so you can also skip it.', tool: 'test' },
      { title: 'Use it', text: 'Export the prompt as Markdown, or keep it in a prompts folder next to your code. Files ending in .prompt.md are recognised as prompts here.' },
    ],
  },
  instructions: {
    summary: 'Make an AGENTS.md specific enough for a coding agent to follow.',
    files: () => [{ path: 'AGENTS.md', content: `# AGENTS.md

Guidance for AI coding agents working in this repository.

## What this project is

A web shop built with TypeScript and React.

## Commands

| Task | Command |
| --- | --- |
| Install | \`npm ci\` |
| Test | \`\` |

## Conventions

- Write good code.
` }],
    steps: [
      { title: 'Meet your practice instructions', text: 'Coding agents read AGENTS.md (or CLAUDE.md) before they work in a repository. It should hold what they cannot work out from the code. This one is too vague.' },
      { title: 'Give the exact command', text: 'An agent can only check its work if it knows how. Fill in the Test command in the table, between the backticks.', anchor: '| Test |',
        done: ({ source }) => /^\|\s*Test\s*\|\s*`[^`\s][^`]*`/m.test(source), example: source => /^\|\s*Test\s*\|.*$/m.test(source) ? source.replace(/^\|\s*Test\s*\|.*$/m, '| Test | `npm test` |') : `${source.trimEnd()}\n\n| Task | Command |\n| --- | --- |\n| Test | \`npm test\` |\n` },
      { title: 'Replace a vague rule', text: '“Write good code” changes nothing. Replace it with a rule someone could check, such as where code goes or which library to use.', anchor: 'Write good code',
        done: ({ source }) => !/write good code/i.test(source) && hasSection(source, 'Conventions'), example: source => fillSection(source.replace(/^.*write good code.*\n?/gim, ''), 'Conventions', '- Put shared logic in `src/lib/` and add a test for it.') },
      { title: 'Set the limits', text: 'Say what the agent must do before it finishes and what it must ask about first. Add a section called “## Before you finish”.', anchor: '## Conventions',
        done: ({ source }) => hasSection(source, 'Before you finish'), example: source => fillSection(source, 'Before you finish', '- Run the tests and fix what fails.\n- Ask before adding a dependency or changing the database.') },
      { title: 'Ask for a review', text: 'Open Assist and choose Review for feedback without changes. Improve and Tighten show their edits first, and you decide what to apply. This needs a connected model, so you can also skip it.', tool: 'assist' },
      { title: 'Use it', text: 'Save the file in the top folder of your repository. In Chrome and Edge, open that folder here and your edits save straight back to disk. Keep it short: agents read all of it every time.' },
    ],
  },
  subagent: {
    summary: 'Give a specialist a clear job, limits and a report.',
    files: () => [{ path: 'test-writer.md', content: `---
name: test-writer
description: Helps with tests.
model: inherit
---

You write unit tests.

When you are called:

1. Read the code you were pointed to.
2. Write tests for its behaviour, including the edge cases.
3. Run them.

## Report
` }],
    steps: [
      { title: 'Meet your practice subagent', text: 'A subagent is a specialist that a main agent hands work to. It starts fresh, so this file is most of what it knows. The top part says who it is, the rest is its instructions.' },
      { title: 'Say when work should go to it', text: 'The main agent decides by the description. “Helps with tests” does not say when. Add the moment to call it.', tool: 'check', anchor: 'description:',
        done: ({ checks }) => without(checks, 'description-'), example: source => setField(source, 'description', 'Writes and runs unit tests. Use after code has been added or changed, or when the user asks for tests.') },
      { title: 'Set its limits', text: 'A specialist should not wander. Add a section called “## Limits” that says what it must leave alone.', anchor: '3. Run them.',
        done: ({ source }) => hasSection(source, 'Limits'), example: source => fillSection(source, 'Limits', '- Change test files only. If the code itself has a bug, report it and leave it.') },
      { title: 'Say what to report back', text: 'The main agent usually sees only the final report. Under “Report”, list what it must contain.', anchor: '## Report',
        done: ({ source }) => hasSection(source, 'Report'), example: source => fillSection(source, 'Report', '- Which tests you added, and whether they pass.\n- Bugs you found, with file and line.\n- What you did not test.') },
      { title: 'Try it on a task', text: 'Open Test and describe a task as the main agent would. You get one reply using this text; tools do not run. This needs a connected model, so you can also skip it.', tool: 'test' },
      { title: 'Use it', text: 'Save the file where your agent looks for subagents. For Claude Code that is .claude/agents in your repository.' },
    ],
  },
  document: {
    summary: 'Learn the editor itself: formatting, layouts, saving and sharing.',
    files: () => [{ path: 'Editor tour.md', content: `# Editor tour

This is ordinary Markdown. Please make me bold.

## To do

- [ ] Tick this box
- [ ] Try another layout

## A table
` }],
    steps: [
      { title: 'Write on one side, read on the other', text: 'Markdown is plain text with a few marks for formatting. Switch between Editor, Split and Preview at the top. Split shows both.' },
      { title: 'Make text bold', text: 'Select the words “make me bold”, then press B in the toolbar, or ⌘B on a Mac and Ctrl+B elsewhere.', anchor: 'make me bold',
        done: ({ source }) => /(\*\*|__)[^*_\n]*make me bold[^*_\n]*\1/.test(source), example: source => source.includes('make me bold') ? source.replace('make me bold', '**make me bold**') : `${source.trimEnd()}\n\n**make me bold**\n` },
      { title: 'Tick a box', text: 'Checklists are written with square brackets. Put an x between the brackets, like [x], to tick one.', anchor: '- [ ] Tick this box',
        done: ({ source }) => /^\s*[-*+] \[x\] /im.test(source), example: source => /^(\s*[-*+]) \[ \] /m.test(source) ? source.replace(/^(\s*[-*+]) \[ \] /m, '$1 [x] ') : `${source.trimEnd()}\n\n- [x] Tick this box\n` },
      { title: 'Add a table', text: 'Put the cursor under “A table” and press the table button at the end of the toolbar. Then replace the sample text.', anchor: '## A table',
        done: ({ source }) => /^\|.*\|\s*\n\|[ :|-]+\|/m.test(source), example: source => `${source.trimEnd()}\n\n| Column 1 | Column 2 |\n| --- | --- |\n| Cell 1 | Cell 2 |\n` },
      { title: 'Save, share and export', text: 'Documents are kept in this browser. Files opened from your computer in Chrome and Edge can be saved back to disk. Share makes a read-only link that holds the document itself, and Export downloads Markdown, text, PDF, Word or HTML.' },
      { title: 'Work with a coding agent', text: 'Turn on Agent bridge under Settings & About in the sidebar to let Claude Code, Cursor and others read and edit the open document. You can undo their edits.' },
    ],
  },
};

/** The lesson and step a saved practice document is at, or null when the saved value makes no sense. */
export function guideAt(progress: GuideProgress | undefined) {
  if (!progress || !Object.hasOwn(guides, progress.guide)) return null;
  const guide = guides[progress.guide];
  const index = Number.isInteger(progress.step) ? Math.max(0, Math.min(guide.steps.length - 1, progress.step)) : 0;
  return { guide, index, step: guide.steps[index] };
}
