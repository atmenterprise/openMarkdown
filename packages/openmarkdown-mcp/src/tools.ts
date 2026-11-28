import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';
import type { Bridge } from './bridge.js';
import { maxDocumentBytes, readMarkdownFile } from './files.js';

export type ToolOptions = {
  bridge: Bridge;
  appUrl: string;
  launch: (url: string) => Promise<unknown>;
  /** How long open_in_editor waits for a freshly launched window to connect. */
  launchTimeoutMs?: number;
};

const markdown = z.string().max(maxDocumentBytes, 'Markdown must be 2 MB or smaller.');
const highlightDiff = z.boolean().optional().describe('Select the changed text and briefly flash the editor so the user sees what changed.');

function ok(value: unknown): CallToolResult {
  return { content: [{ type: 'text', text: JSON.stringify(value, null, 2) }] };
}
function failure(error: unknown): CallToolResult {
  return { isError: true, content: [{ type: 'text', text: error instanceof Error ? error.message : String(error) }] };
}
const guarded = <A>(handler: (args: A) => Promise<CallToolResult>) => async (args: A) => {
  try { return await handler(args); } catch (error) { return failure(error); }
};

/** The editor URL with the bridge port in the fragment, which survives the domain's redirect and opts the tab in. */
export function launchUrl(appUrl: string, port: number) {
  const url = new URL(appUrl);
  url.hash = `mcp=${port}`;
  return url.href;
}

export function registerTools(server: McpServer, { bridge, appUrl, launch, launchTimeoutMs = 45_000 }: ToolOptions) {
  server.registerTool('get_active_document', {
    title: 'Get active openMarkdown document',
    description: 'Read the document open in the openMarkdown editor: file name, unsaved-changes flag, full Markdown, '
      + 'the text the user has selected, the selection range (0-based character offsets, 1-based lines) and the cursor line. '
      + 'Use selectedText/selectionRange to edit only what the user highlighted.',
    annotations: { readOnlyHint: true, openWorldHint: false },
  }, guarded(async () => ok(await bridge.call('getActiveDocument'))));

  const update = (defaultMode: 'selection' | 'full') => guarded(async (args: { mode?: 'selection' | 'full'; markdown: string; highlightDiff?: boolean }) => {
    const mode = args.mode ?? defaultMode;
    return ok(await bridge.call('updateContent', { mode, markdown: args.markdown, highlightDiff: args.highlightDiff }));
  });
  const updateSchema = (defaultMode: 'selection' | 'full') => ({
    mode: z.enum(['selection', 'full']).optional()
      .describe(`"selection" replaces only the text the user highlighted (or inserts at the cursor when nothing is selected); "full" replaces the whole document. Defaults to "${defaultMode}".`),
    markdown: markdown.describe('The replacement Markdown.'),
    highlightDiff,
  });

  server.registerTool('replace_selection', {
    title: 'Replace selection in openMarkdown',
    description: 'Replace the text the user has highlighted in openMarkdown with new Markdown, as one undoable edit (Cmd/Ctrl+Z reverts it). '
      + 'Call get_active_document first to see the selection. The document is left unsaved for the user to review.',
    inputSchema: updateSchema('selection'),
    annotations: { destructiveHint: false, idempotentHint: false, openWorldHint: false },
  }, update('selection'));

  server.registerTool('update_editor_content', {
    title: 'Update openMarkdown document',
    description: 'Replace the whole document (mode "full", the default) or the current selection (mode "selection") in openMarkdown '
      + 'as one undoable edit. Only the changed span is rewritten, so the user keeps their place. The document is left unsaved for review.',
    inputSchema: updateSchema('full'),
    annotations: { destructiveHint: false, idempotentHint: true, openWorldHint: false },
  }, update('full'));

  server.registerTool('scroll_to_heading', {
    title: 'Scroll openMarkdown to a heading',
    description: 'Smoothly scroll the openMarkdown editor and preview to a Markdown heading. Matching ignores case and formatting; '
      + 'an exact title wins over a partial one. When nothing matches, the error lists the document\'s headings.',
    inputSchema: { headingText: z.string().min(1).describe('The heading text, without the leading #.') },
    annotations: { readOnlyHint: true, openWorldHint: false },
  }, guarded(async ({ headingText }) => ok(await bridge.call('scrollToHeading', { headingText }))));

  server.registerTool('open_in_editor', {
    title: 'Open in openMarkdown',
    description: 'Show Markdown to the user in openMarkdown. Pass `markdown` (with an optional `title`) to open it in a new tab, or '
      + '`filePath` to open a copy of a local .md file. With neither, it just brings openMarkdown to the front. '
      + 'If no openMarkdown window is connected it launches one (Chrome, Edge or Chromium) and waits for it.',
    inputSchema: {
      filePath: z.string().min(1).optional().describe('Path to a .md, .markdown or .txt file; relative paths resolve from the working directory.'),
      markdown: markdown.optional().describe('Markdown to open in a new tab.'),
      title: z.string().min(1).max(200).optional().describe('Tab name, e.g. "Release notes.md". Defaults to the file name or "Agent notes.md".'),
    },
    annotations: { destructiveHint: false, openWorldHint: true },
  }, guarded(async ({ filePath, markdown: text, title }) => {
    if (filePath && text !== undefined) throw new Error('Pass either filePath or markdown, not both.');
    const file = filePath ? await readMarkdownFile(filePath) : undefined;

    let launched = false;
    if (!(await bridge.status()).tabs) {
      await launch(launchUrl(appUrl, bridge.port));
      launched = true;
      if (!await bridge.waitForTab(launchTimeoutMs)) {
        throw new Error(`Opened ${appUrl} but it did not connect within ${Math.round(launchTimeoutMs / 1000)} seconds. `
          + 'If the browser asked to allow access to apps on this device, allow it and call open_in_editor again. '
          + 'Otherwise turn on "Agent bridge" in the openMarkdown footer.');
      }
    }
    const content = file?.content ?? text;
    if (content === undefined) {
      const { focused } = await bridge.call('focus');
      return ok({ launched, focused });
    }
    const result = await bridge.call('openDocument', { title: title ?? file?.name ?? 'Agent notes.md', markdown: content, sourcePath: file?.path });
    return ok({ ...result, launched, ...(file && { note: 'Opened as a copy: edits in openMarkdown are not written back to this file unless the user saves it there.' }) });
  }));
}
