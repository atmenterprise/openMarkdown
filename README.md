# openMarkdown

> A premium, easy, and secure web-based Markdown Collaborator and Viewer.

**openMarkdown** is a fast, responsive, and locally-secure Markdown editor and formatter built using modern web technologies. Designed with a focus on user experience, it features a fluid tabbed workspace, real-time live preview rendering, drag-and-drop file imports, session persistence, and fully customizable themes.

---

## ✦ Key Features

- **Tabbed Workspace**: Edit and preview multiple Markdown files simultaneously. Rename tabs on the fly by double-clicking on the tab title.
- **Drag-and-Drop file imports**: Drop `.md` or `.txt` files directly into the browser window to open them as new tabs instantly.
- **Live GFM Preview**: Real-time side-by-side rendering using GitHub Flavored Markdown (GFM) logic (including checklists, custom tables, blockquotes, code-blocks, etc.).
- **Multiple Workspace Layouts**: Swap layouts on the fly depending on your current focus:
  - **Split View** (Side-by-side Editor & Preview)
  - **Editor Mode** (Full width code input)
  - **Preview Mode** (Full width formatted reading view)
- **Visual Theme Presets**:
  - **Sleek Dark**: Custom-tailored dark theme with subtle glows.
  - **Light Presets**: A clean, accessible light mode.
  - **Warm Sepia**: Optimized for long reading sessions and reduced eye strain.
- **Dynamic Text Scale**: Adjust font size dynamically from `11px` to `24px` for optimal viewing and coding readability across both editor and preview sections.
- **Session Persistence**: Safe and secure browser session state management. Your active layout, theme, font size, active tab, and tab contents are saved in the browser's local storage. You won't lose your work on accidental page refreshes.
- **Live File Sync**: In Chrome and Edge, files you open from your computer stay linked. Changes made on disk, for example by an AI coding agent or a terminal command, appear within half a second without losing your cursor, scroll position or undo history. If you have unsaved edits, you choose whether to reload or keep them. Save writes back to the file (⌘S / Ctrl+S).
- **Coding-agent bridge (MCP)**: Claude Code, Codex CLI, Cursor and other MCP clients can read the document you have open and your selection, rewrite the selection as an undoable edit, scroll to a heading, and open new tabs. This goes through the local [`@appsthatmatter/openmarkdown-mcp`](packages/openmarkdown-mcp) server, which you turn on under **Agent bridge** in the top bar or footer.
- **Privacy First**: Completely client-side execution. Your drafts and files are processed locally in your browser and never sent to external servers or databases.

---

## Open local Markdown files

Install OpenMarkdown from the address bar or browser menu in a desktop browser that supports web app file handling, such as Chrome or Microsoft Edge. Then right-click a `.md` or `.markdown` file in File Explorer (Windows), Finder (macOS), or your Linux file manager and choose **Open with → OpenMarkdown**. Approve the browser’s file access prompt if it appears. In Safari, use drag-and-drop or Upload files. OpenMarkdown reads the file locally and opens it in Preview. The site’s **Desktop setup** link has setup steps for each platform.

---

## 🛠️ Tech Stack

- **Core Framework**: [React 19](https://react.dev/) + [TypeScript](https://www.typescriptlang.org/)
- **Bundler & Dev Server**: [Vite](https://vite.dev/)
- **Styling**: Vanilla CSS (Fluid layouts, glassmorphism borders, theme-aware CSS variables, and dynamic transition animations)
- **Markdown Processing**: Powered by `react-markdown` and `remark-gfm`

---

## 🏗️ Architecture

openMarkdown is a static, client-only single-page app. Documents never leave the browser: they are kept in `localStorage`, shared through compressed URL fragments, and exported in the browser. See [AGENTS.md](AGENTS.md) for the module layout, design rules and conventions contributors (human or AI) are expected to follow.

---

## 🚀 Getting Started

### Prerequisites

Make sure you have [Node.js](https://nodejs.org/) installed (v20.19 or newer; `.nvmrc` pins v22).

### Installation

1. Clone the repository:
   ```bash
   git clone https://github.com/atmenterprise/openMarkdown.git
   cd openMarkdown
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

### Running Locally

To start the local development server:
   ```bash
   npm run dev
   ```
Open your browser and navigate to `http://localhost:5173`.

### Quality checks

```bash
npm run check   # typecheck + lint + unit tests
```

### Production Build

```bash
npm run build
```
The output is written to `dist/`, ready to be served from any static host. Pushes to `main` deploy it to GitHub Pages.

---

## 📂 Project Structure

```text
├── public/                  # Static assets served as-is (icons, manifest, guide images)
├── src/
│   ├── main.tsx             # Entry point: mounts <App/> and global styles
│   ├── App.tsx              # Hash router: workspace, shared document, desktop guide
│   ├── components/          # Reusable UI pieces (header, dialogs, editor, icons)
│   ├── hooks/               # React hooks wrapping lib/ services (agent bridge)
│   ├── views/               # Top-level screens selected by the router
│   ├── lib/                 # Framework-free logic (storage, share links, editing, export)
│   │   └── export/          # Markdown → md / txt / html / pdf / docx
│   ├── content/             # Static copy such as the welcome document
│   ├── styles/              # Global stylesheet and shared preview styles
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
