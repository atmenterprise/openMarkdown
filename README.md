# openMarkdown

> Write, check and test skills, prompts and instructions for AI agents. A calm Markdown editor for everything else.

**openMarkdown** runs entirely in your browser. Start a skill or prompt from a template, see mistakes as you type, and connect your own model to help write and test it. It is also a full Markdown editor: write with a live preview, open many documents at once, keep files on disk in sync, share a read-only copy as a link, and export to Markdown, text, PDF, Word or HTML. There is no account and no server of ours: your documents stay on your device unless you share them, connect a coding agent, or ask a model you connected.

---

## ✦ Key Features

### For AI agent projects

- **Start page**: Each visit opens with "What are you building?", with your recent documents one click away. **Home** in the sidebar brings it back.
- **Interactive guide**: Learn by fixing a practice file. There is a short lesson for skills, prompts, agent instructions, subagents and the editor itself; steps tick themselves off as you do them, and the Check steps work without a key. Open it from the start page or **Settings & About**. The same advice is there as a document to read.
- **Templates**: Start a skill (`SKILL.md`, with optional `references/` and `scripts/`), a prompt with `{{variables}}`, agent instructions (`AGENTS.md`, `CLAUDE.md`), a subagent or a blank document. In Chrome and Edge the files are created straight in a folder you choose, and existing files are never overwritten.
- **Drafts**: In any browser, keep a new skill as a draft and download it as a ZIP. Chrome and Edge can also save it to a folder later.
- **Skill details**: Edit a skill's name, description and other frontmatter in a form. Comments and field order in the file are kept.
- **Check**: Finds problems as you type, such as an invalid name, a missing description or a link to a file that does not exist, with one-click fixes for some. It follows the [Agent Skills specification](https://agentskills.io/specification) and needs no key.
- **Assist**: Ask a model to draft, improve, tighten or review a document. You see every change before you apply it, and can undo it afterwards.
- **Test**: Fill in a prompt's variables, or try a skill on a sample request, and read the reply. This is one reply using the skill's text: scripts and tools do not run.
- **Connect a model**: Sign in with OpenRouter, which makes a key with a spending limit and an end date, or use a model on your own computer (Ollama, LM Studio). Pasting a Claude, OpenAI, Gemini or compatible key is possible under **Advanced**, but providers advise against keys in a browser. Requests go from your browser straight to the service, only when you press a button. Keys are held in memory only: reloading or closing the page forgets them.

### For all your Markdown

- **Clean, focused workspace**: A collapsible, resizable sidebar (drag its edge) lists your documents and open folders in sections you can fold away, and a slim top bar holds everything you need for the open one: layout, Share, Export and display settings. On phones the sidebar opens as a drawer.
- **Several documents at once**: Create, upload or drop as many documents as you like. Click a document's name in the top bar (or double-click it in the sidebar) to rename it.
- **Drag-and-drop imports**: Drop `.md`, `.markdown` or `.txt` files (up to 2 MB each) anywhere in the window to open them.
- **Folders**: Choose **Open folder** in the sidebar or the top bar (or drop folders on the window) to browse them as trees with all their sub-folders. Open as many folders as you like: each gets its own section that you can collapse, reload or close. Markdown and text files (`.md`, `.markdown`, `.txt`) open with a click; other files are shown greyed out. In Chrome and Edge, files opened from a folder stay in sync with disk and can be saved back; in other browsers they open as copies. Open folders are not remembered between visits.
- **Live GFM preview**: GitHub Flavored Markdown rendering, including tables, task lists, blockquotes and code blocks.
- **Three layouts**: Switch between **Editor**, **Split** (side by side) and **Preview** from the top bar. **Full screen** gives you a distraction-free reading view.
- **Formatting toolbar**: Headings, bold, italic, strikethrough, inline code, lists, checklists, quotes, links, images, code blocks and tables, with tooltips that show keyboard shortcuts.
- **Themes and text size**: Light, Dark and Sepia themes, and text from `11px` to `24px`, all in the **Display** menu.
- **Share links**: Share a read-only snapshot of a document as a link. The document is compressed into the link's fragment, which browsers never send to a server.
- **Export**: Download as Markdown, plain text, PDF, Word (`.docx`) or HTML from the **Export** menu.
- **Saved between visits**: Documents, the open document, layout, theme, text size, and the sidebar's state and width are kept in your browser's local storage.
- **Live file sync**: In Chrome and Edge, files you open from your computer stay linked. Changes made on disk, for example by an AI coding agent or a terminal command, appear within half a second without losing your cursor, scroll position or undo history. If you have unsaved edits, a banner lets you choose whether to reload from disk or keep your changes. **Save** writes back to the file.
- **Coding-agent bridge (MCP)**: Claude Code, Codex CLI, Cursor and other MCP clients can read the open document and your selection, rewrite the selection as an undoable edit, scroll to a heading, and open new documents. Edits stay unsaved so you can review them first. This goes through the local [`@appsthatmatter/openmarkdown-mcp`](packages/openmarkdown-mcp) server, which you turn on under **Settings & About → Agent bridge** at the bottom of the sidebar.
- **Installable app**: Install openMarkdown as a desktop app (PWA) and open Markdown files straight from your file manager.
- **Privacy first**: Everything runs client-side, and we never receive your files. Their text goes to a model provider only when you connect one and ask it for something.
- **Product updates**: Subscribe to Apps That Matter updates or the Substack newsletter from **Settings & About → Subscribe for updates**. Only the email and details you type into the form are sent, never your documents.

### Keyboard shortcuts

| Action | macOS | Windows / Linux |
| --- | --- | --- |
| Bold | ⌘B | Ctrl+B |
| Italic | ⌘I | Ctrl+I |
| Save a linked file to disk | ⌘S | Ctrl+S |
| Show or hide the sidebar | ⌘\ | Ctrl+\ |
| Undo an edit (including agent edits) | ⌘Z | Ctrl+Z |
| Leave full screen | Esc | Esc |

---

## Open local Markdown files

Install openMarkdown from **Settings & About → Install app** in the sidebar, or from the address bar or browser menu, in a desktop browser that supports web app file handling, such as Chrome or Microsoft Edge. Then right-click a `.md` or `.markdown` file in File Explorer (Windows), Finder (macOS) or your Linux file manager and choose **Open with → OpenMarkdown**. Approve the browser's file access prompt if it appears. In Safari, use drag-and-drop or **Upload files**. openMarkdown reads the file locally and opens it in Preview. **Settings & About → Desktop setup** has steps for each platform.

---

## 🛠️ Tech Stack

- **Core framework**: [React 19](https://react.dev/) + [TypeScript](https://www.typescriptlang.org/)
- **Bundler and dev server**: [Vite](https://vite.dev/)
- **Styling**: [Tailwind CSS v4](https://tailwindcss.com/) on theme-aware CSS variables (light, dark, sepia), with the [Geist](https://vercel.com/font) typeface
- **UI primitives**: [Radix UI](https://www.radix-ui.com/) (dialogs, menus, tooltips, toggle group) in [shadcn/ui](https://ui.shadcn.com/)-style wrappers, with [Lucide](https://lucide.dev/) icons
- **Markdown**: [`react-markdown`](https://github.com/remarkjs/react-markdown) and [`remark-gfm`](https://github.com/remarkjs/remark-gfm)
- **AI and skills**: [`@anthropic-ai/sdk`](https://github.com/anthropics/anthropic-sdk-typescript) (loaded only when you connect Claude), [`yaml`](https://eemeli.org/yaml/) for frontmatter and [`fflate`](https://github.com/101arrowz/fflate) for ZIP downloads
- **Export**: [`pdfmake`](https://pdfmake.github.io/docs/) and [`docx`](https://docx.js.org/), loaded only when you export

---

## 🏗️ Architecture

openMarkdown is a static, client-only single-page app. Documents are kept in `localStorage`, shared through compressed URL fragments, and exported in the browser. The only code that sends their text anywhere is the opt-in agent bridge (to your own computer) and the opt-in model connection (to the provider you choose). See [AGENTS.md](AGENTS.md) for the module layout, design rules and conventions that contributors (human or AI) are expected to follow.

---

## 🚀 Getting Started

### Prerequisites

[Node.js](https://nodejs.org/) v20.19 or newer (`.nvmrc` pins v22). npm is the only supported package manager.

### Installation

1. Clone the repository:
   ```bash
   git clone https://github.com/atmenterprise/openMarkdown.git
   cd openMarkdown
   ```

2. Install dependencies:
   ```bash
   npm ci
   ```

### Running locally

```bash
npm run dev
```

Then open `http://localhost:5173`.

### Quality checks

```bash
npm run check   # typecheck + lint + unit tests (including the MCP package)
```

### Production build

```bash
npm run build
```

The output is written to `dist/`, ready to be served from any static host. Pushes to `main` deploy it to GitHub Pages.

---

## 📂 Project Structure

```text
├── public/                  # Static assets served as-is (icons, manifest, guide images)
├── src/
│   ├── main.tsx             # Entry point: applies the saved theme, mounts <App/> and global styles
│   ├── App.tsx              # Hash router: workspace, shared document, desktop guide
│   ├── views/               # Top-level screens selected by the router
│   ├── components/          # Reusable UI (home, document sidebar, folder tree, skill form, dialogs, editor)
│   │   ├── agent/           # Agent panel: Check, Assist and Test
│   │   └── ui/              # Styled Radix primitives: Button, Dialog, DropdownMenu, Tooltip
│   ├── hooks/               # React hooks wrapping lib/ services (agent bridge, folders, model connection)
│   ├── lib/                 # Framework-free logic (storage, share links, editing, file sync, folder trees, skill checks, export)
│   │   ├── ai/              # Model providers, key storage and streaming
│   │   └── export/          # Markdown → md / txt / html / pdf / docx
│   ├── content/             # Templates, model instructions, interactive lessons and the welcome document
│   ├── styles/              # Tailwind entry and theme tokens; preview styles shared with HTML export
│   └── types/               # Shared types and ambient module declarations
├── packages/
│   └── openmarkdown-mcp/    # MCP server + local WebSocket bridge for coding agents (npm workspace)
├── tests/                   # node:test unit tests
├── AGENTS.md                # Conventions for contributors and coding agents
├── index.html               # HTML entry point
└── package.json
```

---

## 📄 License

Copyright 2026 Apps That Matter. Licensed under the [Apache License, Version 2.0](LICENSE); see also [NOTICE](NOTICE).

Unless required by applicable law or agreed to in writing, software distributed under the License is distributed on an "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
