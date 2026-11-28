import { readFileSync } from 'node:fs';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { Bridge, defaultPort } from './bridge.js';
import { launchBrowser } from './launch.js';
import { registerTools } from './tools.js';

const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as { version: string };
// stdout carries MCP messages; everything human-readable goes to stderr.
const log = (message: string) => process.stderr.write(`[openmarkdown-mcp] ${message}\n`);

const usage = `openmarkdown-mcp ${version}
MCP server (stdio) that connects coding agents to the openMarkdown editor.

Usage: npx -y @appsthatmatter/openmarkdown-mcp

Environment:
  OPENMARKDOWN_MCP_PORT          WebSocket port on 127.0.0.1 (default ${defaultPort})
  OPENMARKDOWN_APP_URL           Editor URL to launch (default https://openmarkdown.appsthatmatter.uk/)
  OPENMARKDOWN_BROWSER           Browser executable for open_in_editor (default: Chrome, Edge or Chromium)
  OPENMARKDOWN_ALLOWED_ORIGINS   Extra comma-separated origins allowed to connect
`;

function parsePort(value: string | undefined) {
  if (value === undefined || value === '') return defaultPort;
  const port = Number(value);
  if (!Number.isInteger(port) || port < 1024 || port > 65535) {
    log(`OPENMARKDOWN_MCP_PORT must be a whole number from 1024 to 65535; got "${value}".`);
    process.exit(2);
  }
  return port;
}

async function main() {
  const args = process.argv.slice(2);
  if (args.includes('--help') || args.includes('-h')) { process.stdout.write(usage); return; }
  if (args.includes('--version') || args.includes('-v')) { process.stdout.write(`${version}\n`); return; }

  const bridge = new Bridge({ port: parsePort(process.env.OPENMARKDOWN_MCP_PORT), log });
  void bridge.start();

  const server = new McpServer({ name: 'openmarkdown', title: 'openMarkdown', version }, {
    instructions: 'Tools for the openMarkdown editor open in the user\'s browser. Call get_active_document to see what the user is '
      + 'viewing and what they selected; use replace_selection to rewrite only the highlighted text, update_editor_content for the '
      + 'whole document, scroll_to_heading to show a section, and open_in_editor to show new Markdown or a local file. '
      + 'Edits are undoable and left unsaved for the user to review.',
  });
  registerTools(server, { bridge, appUrl: process.env.OPENMARKDOWN_APP_URL || 'https://openmarkdown.appsthatmatter.uk/', launch: launchBrowser });

  let closing = false;
  const shutdown = async () => {
    if (closing) return;
    closing = true;
    await bridge.stop().catch(() => {});
    process.exit(0);
  };
  const transport = new StdioServerTransport();
  transport.onclose = () => void shutdown();
  process.stdin.on('end', () => void shutdown());
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) process.on(signal, () => void shutdown());
  await server.connect(transport);
}

main().catch(error => {
  log(error instanceof Error ? error.stack ?? error.message : String(error));
  process.exit(1);
});
