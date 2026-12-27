/** Starting points offered on the home screen and in the New dialog. */
import { setFrontmatterField } from '../lib/frontmatter';
import type { ProjectFile } from '../lib/projectFiles';

export type TemplateId = 'skill' | 'prompt' | 'instructions' | 'subagent' | 'document';
export type TemplateInput = { name: string; description: string; references: boolean; scripts: boolean };
type Template = {
  label: string;
  summary: string;
  /** How the name is used: as a skill-style identifier, as a file name, or fixed by the file format. */
  naming: 'identifier' | 'file' | 'fixed';
  namePlaceholder: string;
  descriptionLabel?: string;
  descriptionPlaceholder?: string;
  files: (input: TemplateInput) => ProjectFile[];
};

/** Put name and description into a frontmatter block, quoted where YAML needs it. */
function withFields(body: string, fields: [string, string][]) {
  return fields.reduce((source, [key, value]) => {
    const edit = setFrontmatterField(source, key, value);
    return edit ? source.slice(0, edit.start) + edit.text + source.slice(edit.end) : source;
  }, `---\n---\n\n${body}`);
}

const title = (name: string) => {
  const words = name.replace(/[-_]+/g, ' ').trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
};
const withExtension = (name: string, extension: string) => /\.(md|markdown|txt)$/i.test(name) ? name : name + extension;

const skillBody = ({ name, references, scripts }: TemplateInput) => `# ${title(name)}

## Steps

1. Read the request and find what the user wants to end up with.
2. Do the work.
3. Check the result against the rules below before replying.
${scripts ? '\nRun `scripts/example.py` for the parts that must be exact. Do not rewrite its logic by hand.\n' : ''}
## Rules

- Say what must always be true of the result.
- Say what to do when something is missing or unclear.

## Example

**Request:** What the user might type.

**Result:** What a good answer looks like.
${references ? '\n## More detail\n\nRead [references/reference.md](references/reference.md) when you need the full rules.\n' : ''}`;

const referenceBody = `# Reference

Put long or rarely needed detail here. Agents read this file only when SKILL.md sends them to it.

## Contents

- Terms
- Edge cases

## Terms

## Edge cases
`;

const scriptBody = `"""Example helper. Agents run this file; they do not need to read it."""
import sys


def main() -> int:
    if len(sys.argv) != 2:
        print("Usage: python scripts/example.py <input>", file=sys.stderr)
        return 1
    print(f"Received: {sys.argv[1]}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
`;

export const templates: Record<TemplateId, Template> = {
  skill: {
    label: 'Skill', summary: 'Teach an agent a task: a SKILL.md with optional references and scripts.', naming: 'identifier', namePlaceholder: 'pdf-forms',
    descriptionLabel: 'What does it do, and when should an agent use it?',
    descriptionPlaceholder: 'Fills in PDF forms from structured data. Use when the user asks to complete, fill or submit a PDF form.',
    files: input => [
      { path: `${input.name}/SKILL.md`, content: withFields(skillBody(input), [['name', input.name], ['description', input.description]]) },
      ...(input.references ? [{ path: `${input.name}/references/reference.md`, content: referenceBody }] : []),
      ...(input.scripts ? [{ path: `${input.name}/scripts/example.py`, content: scriptBody }] : []),
    ],
  },
  prompt: {
    label: 'Prompt', summary: 'A reusable prompt with {{variables}} you can fill in and test.', naming: 'file', namePlaceholder: 'summarise-ticket',
    files: ({ name }) => [{ path: withExtension(name, '.prompt.md'), content: `You are a careful assistant helping with {{task}}.

## Input

<input>
{{input}}
</input>

## What to do

1. Read the input in full.
2. Complete the task using only what the input says.
3. If something you need is missing, say what it is instead of guessing.

## Reply format

Reply with the result only, in plain language.
` }],
  },
  instructions: {
    label: 'Agent instructions', summary: 'AGENTS.md or CLAUDE.md: how coding agents should work in a repository.', naming: 'fixed', namePlaceholder: 'AGENTS.md',
    files: ({ name }) => [{ path: name, content: `# ${name}

Guidance for AI coding agents working in this repository.

## What this project is

One or two sentences.

## Commands

| Task | Command |
| --- | --- |
| Install | \`\` |
| Test | \`\` |
| Lint | \`\` |

## Layout

- \`src/\`: 

## Conventions

- 

## Before you finish

- Run the tests and the linter.
- Ask before adding a dependency.
` }],
  },
  subagent: {
    label: 'Subagent', summary: 'A specialist that a main agent can hand work to.', naming: 'identifier', namePlaceholder: 'code-reviewer',
    descriptionLabel: 'What is it good at, and when should work go to it?',
    descriptionPlaceholder: 'Reviews code changes for bugs and missing tests. Use after code has been written or changed.',
    files: ({ name, description }) => [{ path: `${name}.md`, content: withFields(`You are a specialist in ${title(name).toLowerCase()}.

When you are called:

1. Work out what you were asked to look at.
2. Do the work, and nothing beyond it.
3. Report back.

## Report

- What you found, most important first.
- What you did not check.
`, [['name', name], ['description', description], ['model', 'inherit']]) }],
  },
  document: {
    label: 'Blank document', summary: 'An empty Markdown file.', naming: 'file', namePlaceholder: 'notes',
    files: ({ name }) => [{ path: withExtension(name, '.md'), content: '' }],
  },
};
export const templateIds = Object.keys(templates) as TemplateId[];
