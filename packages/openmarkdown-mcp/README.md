# @appsthatmatter/openmarkdown-mcp

An MCP server that connects coding agents (Claude Code, OpenAI Codex CLI, Cursor and other MCP clients) to the document open in [openMarkdown](https://openmarkdown.appsthatmatter.uk). Agents can see what you're reading and what you've selected, rewrite just that selection, jump to a section, and open new Markdown for you to review.

```
agent ──stdio (MCP)──▶ openmarkdown-mcp ──ws://127.0.0.1:45678──▶ openMarkdown tab in Chrome/Edge
```

## Setup

**Claude Code**

```bash
claude mcp add --transport stdio openmarkdown -- npx -y @appsthatmatter/openmarkdown-mcp
```

**Codex CLI**

```bash
codex mcp add openmarkdown -- npx -y @appsthatmatter/openmarkdown-mcp
```

**Cursor and other clients** (`mcp.json`):

```json
{ "mcpServers": { "openmarkdown": { "command": "npx", "args": ["-y", "@appsthatmatter/openmarkdown-mcp"] } } }
```

Then connect the editor in one of two ways:

- **Let the agent do it.** Ask the agent to "open this in openMarkdown". `open_in_editor` launches an app window that connects by itself.
- **Do it yourself.** Open openMarkdown in Chrome or Edge, choose **Agent bridge** in the top bar or footer and click **Turn on**.

When the tab is connected, the status bar shows **MCP Connected**. The first time a public site connects to your computer, Chrome or Edge may ask you to allow access to apps on this device. Allow it.

## Tools

| Tool | What it does |
| --- | --- |
| `get_active_document` | Returns `{ fileName, isDirty, linkedToDisk, fullMarkdown, selectedText, selectionRange, cursorLine }` for the active tab. Offsets start at 0; lines start at 1. |
| `replace_selection` | Replaces the highlighted text. If nothing is selected, inserts at the cursor. Inputs: `{ markdown, mode?, highlightDiff? }`. |
| `update_editor_content` | Replaces the whole document (`mode: "full"`, the default) or the selection. Inputs: `{ markdown, mode?, highlightDiff? }`. |
| `scroll_to_heading` | Smoothly scrolls the editor and preview to a heading. Matching ignores case and formatting. If nothing matches, the error lists the document's headings. Input: `{ headingText }`. |
| `open_in_editor` | Opens `markdown` (with an optional `title`), or a copy of a local `filePath`, in a new tab. With no arguments it brings the window forward. If no tab is connected, it launches one and waits up to 45 seconds. |

Edits go through the browser's editing commands, so they're **undoable with ⌘Z / Ctrl+Z**. Only the changed span is rewritten, and the tab is left unsaved for the user to review. `highlightDiff: true` selects the new text and briefly flashes the editor. In the Preview-only layout the textarea is hidden, so edits still apply but can't be undone; the result then reports `undoable: false`.

## Configuration

| Variable | Default | Purpose |
| --- | --- | --- |
| `OPENMARKDOWN_MCP_PORT` | `45678` | Loopback port for the WebSocket bridge. If you change it, set the same port in openMarkdown's Agent bridge dialog. |
| `OPENMARKDOWN_APP_URL` | `https://openmarkdown.appsthatmatter.uk/` | Editor URL that `open_in_editor` launches. |
| `OPENMARKDOWN_BROWSER` | Chrome, then Edge, Chromium or Brave | Browser executable to launch with `--app=<url>`. |
| `OPENMARKDOWN_ALLOWED_ORIGINS` | — | Extra comma-separated origins allowed to connect, e.g. a self-hosted copy. |

Example with Claude Code: `claude mcp add --transport stdio openmarkdown --env OPENMARKDOWN_MCP_PORT=45700 -- npx -y @appsthatmatter/openmarkdown-mcp`.

## How it works and security

- **Loopback only.** The WebSocket server binds to `127.0.0.1` and is never reachable from the network.
- **Origin allow-list.** Browsers always send an `Origin` header that page scripts can't forge. Only these origins are accepted:
  - `https://openmarkdown.appsthatmatter.uk`
  - `https://atmenterprise.github.io`, where that domain redirects; this allows any page on that GitHub Pages domain
  - `http://localhost:*` and `http://127.0.0.1:*`, for development

  Any other website is refused.
- **DNS-rebinding guard.** The `Host` header must be `127.0.0.1:<port>` or `localhost:<port>`.
- **Request/response matching.** Each call has a UUID and a 5-second timeout. Errors are written as instructions the agent can act on.
- **Several tabs.** Commands go to the tab focused most recently.
- **Several agent sessions.** The first `openmarkdown-mcp` process owns the port. Later ones (another Claude Code session, Codex running alongside) relay through it, and take the port over if it exits.
- **Trust boundary.** Any program already running on your computer as you can also connect to a loopback port. This bridge doesn't try to defend against such programs.
- **Logging.** `stdout` carries only MCP messages; logs go to `stderr`.

The browser only connects after you opt in, or when an agent you run launches it with `#mcp=<port>`. Until then it makes no connection attempts, so other visitors never see console errors or permission prompts.

## Development

```bash
npm install                 # from the repository root (npm workspaces)
npm run build -w @appsthatmatter/openmarkdown-mcp
npm test -w @appsthatmatter/openmarkdown-mcp
# Try a local build with Claude Code before publishing:
claude mcp add --transport stdio openmarkdown-dev -- node "$PWD/packages/openmarkdown-mcp/bin/openmarkdown-mcp.js"
```

Releases are published to npm, tagged and given a GitHub release by GitHub Actions whenever the version in `package.json` changes on `main` (see `AGENTS.md` in the repository).

The wire protocol lives in `src/protocol.ts`, and the web app keeps a copy in `src/lib/agentBridge.ts`. Bump `protocolVersion` in both when a message shape changes. A tab that speaks a different version is disconnected with close code `4000`.

## License

Apache-2.0 © Apps That Matter
