# AGENTS.md

Guidance for AI coding agents and human contributors working on **openMarkdown**.
Read this before changing code. Keep it current when you change the structure or a convention.

## What this project is

A static, client-only workbench for writing AI agent files (skills, prompts, instructions) and other
Markdown (React 19 + TypeScript + Vite, styled with Tailwind
CSS v4 and Radix UI primitives), deployed to
GitHub Pages and installable as a PWA. There is **no backend**. Privacy is a product promise:
document content must never be sent to a server we control.

## Commands

| Task | Command |
| --- | --- |
| Install | `npm ci` (use `npm install <pkg>` only when adding a dependency) |
| Dev server | `npm run dev` → http://localhost:5173 |
| Typecheck | `npm run typecheck` |
| Lint | `npm run lint` (oxlint) |
| Unit tests | `npm test` (Node's built-in `node:test`) |
| All checks | `npm run check` — run before you finish any change (includes the MCP package) |
| MCP package | `npm test -w @appsthatmatter/openmarkdown-mcp` (builds, then runs real-socket tests) |
| Production build | `npm run build` (typechecks, then outputs `dist/`) |

Node `>=20.19` is required (`.nvmrc` pins 22). npm is the only package manager; commit
`package-lock.json` whenever dependencies change and never add `yarn.lock` or `pnpm-lock.yaml`.

## Layout

```text
src/
  main.tsx          Entry: mounts <App/>, imports global CSS. Nothing else.
  App.tsx           Hash router only. Picks a view from location.hash.
  views/            Full screens chosen by the router.
    Workspace.tsx           Editor/preview workspace (tabs, import, export, share).
    SharedDocumentView.tsx  Read-only view for #share=… links.
    SignInCallbackView.tsx  What the OpenRouter popup shows on its way back.
    LocalFilesView.tsx      Desktop "Open with" setup guide (#open-local-files).
  components/       Reusable UI. One default-exported component per file.
    HomeScreen.tsx          Full-screen start page ("What are you building?"), shown on a new visit and when nothing is open.
    EmptyWorkspace.tsx      Editor area while folders are open but no document is.
    NewProjectDialog.tsx    Name, options and destination for a template.
    GuideDialog.tsx         Choose a lesson of the interactive guide, or read Welcome.md instead.
    GuideBar.tsx            The lesson's current step, above its practice document.
    ConnectModelDialog.tsx  Sign in, local server or pasted key, then the model.
    RecoveryNotice.tsx      Start-page link to documents left at the site's old address.
    SkillDetails.tsx        Form over a skill's or subagent's frontmatter; the text stays the source of truth.
    FrontmatterCard.tsx     Read-only frontmatter above a preview, outside the exported article.
    DraftProject.tsx        Sidebar section for a skill that exists only in this browser.
    agent/                  Agent panel: AgentPanel (tabs), CheckTab, AssistTab, TestTab, and ModelBits
                            (named pieces the last two share).
    DocumentSidebar.tsx     Workspace sidebar: action row, one scroll area of sections (open documents, then
                            each open folder), then an always-visible "Support the project" button and one
                            "Settings & About" menu at the bottom (agent bridge, install, desktop setup,
                            privacy and legal, Apps That Matter, subscribe).
    SidebarSection.tsx      Collapsible sidebar section with a sticky header and hover actions.
    FolderBrowser.tsx       One open folder as a SidebarSection holding its tree; only Markdown and text are clickable.
    SidebarResizer.tsx      Drag/keyboard handle that sets the sidebar width.
    SubscribeDialog.tsx     Apps That Matter product-updates signup (same list as appsthatmatter.uk).
    ui/                     shadcn/ui-style wrappers around Radix primitives (Button, Dialog,
                            DropdownMenu, Tooltip). These may export several named parts.
  hooks/            React hooks that wrap lib/ services (useAgentBridge, useFolders, useModelConnection,
                    useModelRequest) or browser events (useInstallPrompt, useMediaQuery).
  lib/              Framework-free TypeScript. No React imports here.
    storage.ts        localStorage access + `storageKeys` (the only place keys live).
    shareLink.ts      gzip + base64url share links in the URL fragment.
    fileLaunch.ts     PWA File Handling (launchQueue) bridge; keeps file handles.
    fileSync.ts       Live sync with files on disk: polling, write lock, open/drop with handles.
    folderTree.ts     Folder trees from a directory handle or `<input webkitdirectory>`; folder picker.
    frontmatter.ts    Read YAML frontmatter and change one field without touching the rest.
    agentDocs.ts      What kind of agent file a document is; prompt variables; file references.
    skillChecks.ts    Problems shown in the Check tab, with fixes.
    projectFiles.ts   Create files in a folder (never overwriting) and ZIP them.
    lineDiff.ts       Line diff for proposed changes; hosts they add.
    ai/               providers.ts is the entry (openProvider); anthropic.ts, openaiCompatible.ts and sse.ts talk
                      to models; openrouterSignIn.ts gets a key by sign-in; credentials.ts has the
                      rules for keys and addresses; errors.ts explains failures in plain words.
    agentBridge.ts    WebSocket client for openmarkdown-mcp (opt-in, backoff, request handling).
    markdownOutline.ts Heading list and fuzzy heading lookup (scroll_to_heading).
    markdownEditing.ts Pure text transforms for the toolbar, plus diffText/mapOffset.
    siteRoutes.ts     Route hashes and shared labels.
    subscription.ts   Product-updates signup: Formspree endpoint, Substack link, submitSubscription().
    cn.ts             `cn()`: merges Tailwind class names (clsx + tailwind-merge).
    export/           index.ts is the public entry; pdf.ts and word.ts are lazy-loaded.
  content/          templates.ts (new files), guides.ts (interactive lessons), welcome.ts (the guide as a
                    document), assistPrompts.ts (what models are asked).
  styles/           index.css (Tailwind entry, theme tokens), markdownPreview.css (rendered Markdown;
                    shared with HTML export, so plain CSS with no Tailwind).
  types/            Shared types (index.ts) and ambient `.d.ts` declarations, including the
                    File System Access API members TypeScript lacks.
tests/              *.test.mjs files run by node:test; helpers/loadModule.mjs loads src/lib modules.
packages/
  openmarkdown-mcp/ Published npm package (npm workspace): MCP stdio server + loopback WebSocket
                    bridge. src/protocol.ts defines the wire protocol; test/ uses real sockets.
public/             Files served verbatim (manifest, icons, guide screenshots).
```

## Design rules

1. **Client-only and private.** Do not add network calls that carry document content,
   analytics, or third-party scripts. One exception is the opt-in agent bridge, which
   talks only to `ws://127.0.0.1` (see rule 9), and the opt-in "Subscribe for updates" form
   (`lib/subscription.ts`), which posts only what the user types into it to the Apps That Matter list. The other exception is a model
   the user connected (rule 12). Sharing works by putting the document into the URL
   fragment (`#share=v1.…`), which browsers never send to the server.
2. **Hash routing.** The site is served from a sub-path on GitHub Pages (`base: './'` in
   `vite.config.ts`). Add routes as hash constants in `lib/siteRoutes.ts` and branch on them in
   `App.tsx`. Use relative asset URLs (`./favicon.svg`), never root-absolute ones.
3. **Logic in `lib/`, UI in `components/` and `views/`.** Anything testable without a DOM
   framework (parsing, text editing, encoding, storage) belongs in `lib/` as plain exported
   functions. Components should call these functions rather than embed the logic.
4. **Persist through `lib/storage.ts`.** Use `readStored` / `writeStored` with a key from
   `storageKeys`. Never call `localStorage` directly elsewhere. Never rename an existing key:
   users would lose saved documents. Validate anything read back from storage.
5. **Keep heavy dependencies lazy.** `pdfmake` and `docx` are loaded with dynamic
   `import()` from `lib/export/index.ts`. Do not import them statically anywhere else.
6. **Limits are deliberate.** Imports accept `.md`, `.markdown`, `.txt` up to 2 MB; share links
   are capped (`maxDocumentBytes`, `maxLinkLength`). Keep UI copy in sync if you change them.
7. **Accessibility is required.** Use native elements or the Radix wrappers in `components/ui`,
   give icon-only controls an `aria-label` (a `Tooltip` does not name a control), and mark
   decorative icons `aria-hidden`. Build modals with `Dialog`/`DialogContent` so focus is trapped
   and restored (see `LegalDialog`, `ShareDialog`). Radix triggers set `data-state` on their child,
   so style a control wrapped in a `Tooltip` from React state, not from its own `data-state`.
8. **Live file sync.** Tabs opened from a local file (picker, drag-and-drop or "Open with")
   keep a `FileLink` in `Workspace` state, in memory only. Only the active tab's file is polled
   (500 ms while visible, immediately on window focus). Follow these rules:
   - Write files only through `writeLinkedFile`, which holds the lock and sets the cooldown so a
     save never reads back as an external change.
   - Never overwrite a tab with `isDirty` set: queue the disk version in `conflicts` and let the
     user choose.
   - Apply disk text with `MarkdownEditorHandle.replaceFromOutside`, which keeps caret, scroll
     and undo. Setting `value` directly loses the undo history.
   - A `.md` download must not clear `isDirty` on a linked tab.
   - A file opened again (picker, drop, "Open with" or a folder) switches to its existing tab: check
     `findLinkedTab` (`isSameEntry`, not the name) before creating one.
   - Open folders (`OpenFolder[]` in `Workspace`, each wrapping a `FolderTree`) are in memory only, like
     file links. Only `.md`, `.markdown` and `.txt` files in them can be opened; files with a handle open as linked
     tabs, so the rules above apply to them. Opening a folder that is already open (`isSameEntry`) reuses it.
   - Create files only through `createFiles`, which never overwrites. There is no delete or rename on disk.
   - A draft project is a set of tabs sharing a `draftProject` id, with paths starting at the project's folder.
9. **Agent bridge (MCP).** `packages/openmarkdown-mcp` exposes MCP tools over stdio and
   relays them over `ws://127.0.0.1:<port>` to the tab the user focused most recently.
   - Never connect without opt-in: either the stored `storageKeys.agentBridge` port or a
     `#mcp=PORT` launch fragment. Failed WebSockets always log console errors and may trigger
     a local-network permission prompt.
   - Browser handlers live in `Workspace` (`useAgentBridge({...})`). They must throw `Error`s
     whose messages tell the agent what to do next.
   - Edits go through `MarkdownEditorHandle` (`replaceRange` / `replaceFromOutside`) so they
     stay undoable, and they leave the tab dirty for the user to review.
   - Keep `src/lib/agentBridge.ts` and `packages/openmarkdown-mcp/src/protocol.ts` in sync, and
     bump `protocolVersion` in both for breaking changes.
   - The package never writes to stdout except MCP messages; log with stderr.
   - The server binds only to 127.0.0.1 and checks `Origin` and `Host` on every handshake.
10. **Styling.** Tailwind CSS v4 utilities in `className`, combined with `cn()`. Colours come from
   the theme variables (`--bg`, `--ink`, `--muted`, `--border`, `--hover`, `--primary`, `--accent`,
   …) defined in `styles/index.css` per `html[data-theme]` and exposed as Tailwind colours
   (`bg-surface`, `text-muted`, `border-border`, …): use those rather than raw palette colours so all
   three themes work. Never rename these variables: `lib/export` copies them into HTML exports.
   No CSS-in-JS or other CSS frameworks. Preview styles that must also appear in HTML exports go
   in `styles/markdownPreview.css` as plain CSS (Tailwind's preflight resets lists and headings,
   so that file sets them explicitly).
11. **UI building blocks.** Use `Button` (variants `primary`, `outline`, `ghost`, `subtle`, `nav`,
   `accent`; `asChild` to style a link), `Dialog`, `DropdownMenu` and `Tooltip` from
   `components/ui` before adding new primitives. Icons come from `lucide-react`, imported by name
   so they tree-shake.
12. **Connected models.** The user signs in with OpenRouter, runs a local model or, as a last resort, pastes an
   API key; there is no key of ours and no proxy.
   - Send a request only from a click, next to text that names the provider, the model and every file included.
   - A key lives only in the state of `useModelConnection`. Never write one to any browser storage, encrypted or not,
     and never put one in a share link, export, log, error message or the MCP bridge. `modelChoice` stores the
     provider, address and model only.
   - A key belongs to one address. Changing the provider or address clears it.
   - Sign-in (`lib/ai/openrouterSignIn.ts`) uses a popup, because leaving the page would drop open folders.
   - Load the Anthropic SDK with `import()`. Every other provider uses the small client in `openaiCompatible.ts`.
   - Never switch models silently: a test must show the model the user picked.
   - Show model output through `ModelMarkdown`, which loads no images; a prompt injection could otherwise leak
     text through an image address. Show proposed edits as a diff and apply them only when the user accepts.
13. **Keys of siblings.** The editor, skill form and agent panel are each keyed by document. Siblings need
   different keys (`details-${id}`), or React keeps stale copies on screen.
14. **Interactive guide.** A lesson works on a real tab; its progress is that tab's `practice` field, so it survives a
   reload. `done` must be false on the untouched practice file and true after the step's `example`
   (`tests/guides.test.mjs`). Steps that need a model must say so and can be skipped. When a feature
   or a template changes, update `content/guides.ts` and `content/welcome.ts` too.
15. **Content security policy.** `vite.config.ts` adds it to builds, not to the dev server, so check a change that loads
   anything new with `npm run build && npx vite preview`. Never allow inline or third-party scripts. Fonts are
   bundled. Plain HTTP is allowed only to the local hosts `parseBaseUrl` accepts; change both together.

## Code conventions

- TypeScript strict-ish settings from `tsconfig.app.json` (`noUnusedLocals`,
  `verbatimModuleSyntax`, `erasableSyntaxOnly`): use `import type` for type-only imports and no
  `enum`s or parameter properties.
- ES modules only. Function components and hooks only; no class components.
- Components: `PascalCase.tsx`, one default export. Modules in `lib/`: `camelCase.ts`, named
  exports.
- Import order: external packages, then internal modules (`../components`, `../lib`, …), then
  types. Omit file extensions in `src/` imports.
- 2-space indentation, single quotes, semicolons.
- Comments explain *why*, not *what*. Keep user-facing copy friendly and plain.

## Tests

- Tests live in `tests/*.test.mjs` and use `node:test` + `node:assert/strict`.
- Pure modules in `lib/` are loaded with `tests/helpers/loadModule.mjs`, which transpiles them
  and injects the browser globals a test fakes (see `tests/fileSync.test.mjs`). It also loads the relative modules and
  npm packages they import. Add tests for new or changed `lib/` behaviour.
- `npm run check` must pass before a change is considered done.

## Dependencies

- Prefer the platform (CompressionStream, File System Access) over new packages. For UI, use the
  `radix-ui` primitives already installed before adding another component library.
- Add runtime packages to `dependencies`, tooling and `@types/*` to `devDependencies`.
- Justify any new dependency by bundle size; anything large must be lazy-loaded.

## Deployment

`.github/workflows/deploy.yml` (actions pinned to commits; only its deploy job may write) runs `npm ci`, `npm run check` and `npm run build` on pushes to `main`
and on pull requests, and publishes `dist/` to the `gh-pages` branch on pushes to `main`.
Never commit `dist/`.

`.github/workflows/mcp-ci.yml` tests the MCP package on Node 20.19/22/24 (Linux and macOS) and
installs the packed tarball to check the `openmarkdown-mcp` bin works, whenever the package changes.

`.github/workflows/release-mcp.yml` releases the MCP package; nobody tags by hand. On every push
to `main` it checks `packages/openmarkdown-mcp/package.json`: a version with no
`openmarkdown-mcp-v<version>` tag and not yet on npm is tested, published to npm (with
provenance), tagged and given a GitHub release. To release, either:

- run **Release openmarkdown-mcp** from the Actions tab and pick `patch` / `minor` / `major` /
  `prerelease` (it commits the bump to `main` as `github-actions[bot]`), or
- bump `version` in a PR (`npm version patch -w @appsthatmatter/openmarkdown-mcp
  --no-git-tag-version`) and merge it.

A version can only be published once. Pre-release versions (`0.2.0-beta.1`) go to the `next`
dist-tag; `npx -y` users get `latest`. The workflow authenticates only with npm trusted publishing
(OIDC; configured on npmjs.com for this repo, workflow `release-mcp.yml`, environment `npm`), so
no npm token or one-time password is involved. A version already on npm but not yet tagged (for
example one published by hand) just gets its tag and GitHub release.

## Licensing

The project is licensed under Apache-2.0 (`LICENSE`, `NOTICE`). Keep `NOTICE` in place, keep
`"license": "Apache-2.0"` in `package.json`, and only add dependencies whose licenses are
compatible with Apache-2.0 (e.g. MIT, BSD, ISC, Apache-2.0; avoid GPL/AGPL).

## Housekeeping

- Delete files, exports and assets that nothing references. Don't leave dead code behind.
- Don't commit editor folders (`.idea/`, `.vscode/`), `.env` files, or generated output.
- Update `README.md` (user-facing) and this file (contributor-facing) when structure changes.
