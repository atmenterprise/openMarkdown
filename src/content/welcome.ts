/** The guide as a document to read. The interactive version is in guides.ts. */
export const welcomeMarkdown = `# Welcome to openMarkdown

**openMarkdown** is a place to write files for AI agents, and any other Markdown. This page explains each kind of file. To learn by doing, choose **Interactive guide** on the start page or under **Settings & About**.

## What do you want to write?

| You want to… | Start with |
| :--- | :--- |
| Teach an agent a task it can use whenever it fits | Skill |
| Ask a model the same kind of thing many times | Prompt |
| Tell coding agents how your repository works | Agent instructions |
| Give a main agent a specialist to hand work to | Subagent |
| Write notes, docs or anything else | Blank document |

## Skill

A skill is a folder with a \`SKILL.md\` file in it.

1. Choose **New → Skill** and give it a name in lowercase, with hyphens.
2. Say what it does **and when to use it**. Agents choose a skill by its description.
3. Write the steps and rules. Leave out what a capable model already knows.
4. Move long detail into \`references/\`, so it is read only when needed.

Without a folder on disk, a skill is kept as a draft. Download it as a ZIP, or save it to a folder in Chrome and Edge.

## Prompt

A prompt is text you reuse. Mark the parts that change with variables:

\`\`\`text
Summarise this ticket for {{audience}}:

{{ticket}}
\`\`\`

State the task, the input, the rules and the format of the reply. Say what to do when something is missing, so the model does not guess.

## Agent instructions

\`AGENTS.md\` and \`CLAUDE.md\` tell coding agents how to work in a repository. Keep them short and exact:

- the commands to install, test and lint
- where things live
- rules that can be checked, not "write good code"
- what to ask about first

## Subagent

A subagent has a description that says when work should go to it, then its own instructions. Give it one job, clear limits and a list of what to report back.

## Blank document

Use the toolbar or type Markdown yourself. Switch between **Editor**, **Split** and **Preview** at the top of the page.

- [x] Headings, lists, tables and checklists
- [ ] Your own words

## Check, Assist and Test

Open **Agent** at the top of the page.

| Tab | What it does | Needs a model |
| :--- | :--- | :--- |
| Check | Finds problems as you type, with fixes for some | No |
| Assist | Drafts, improves or reviews your text. You approve every change. | Yes |
| Test | Fills in a prompt, or tries a file on a sample request | Yes |

Connect a model by signing in with OpenRouter, or use one on your own computer. You can also paste an API key, but that is less safe. The connection ends when you reload or close the page. Nothing is sent until you press a button, and it goes straight to the service you chose. A test is one reply: scripts and tools do not run.

## Where your files live

- **On your computer.** In Chrome and Edge, open a file or folder to edit it here and save it back. Changes made by other programs appear here too.
- **In this browser.** Everything else is kept here between visits. Download a copy of anything important.

## Share and connect

- **Share** makes a read-only link that holds the document itself. Anyone with the link can read it.
- **Export** downloads Markdown, plain text, PDF, Word or HTML.
- **Agent bridge**, under **Settings & About**, lets coding agents on your computer read and edit the open document. You can undo their edits.
`;
