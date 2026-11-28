import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

export type LaunchCandidate = { command: string; args: string[]; waitForExit?: boolean; verbatim?: boolean };

/** Ways to open `url` as a Chromium app window on this platform, best first. */
export function launchCandidates(url: string, platform = process.platform, env = process.env): LaunchCandidate[] {
  const app = `--app=${url}`;
  if (env.OPENMARKDOWN_BROWSER) return [{ command: env.OPENMARKDOWN_BROWSER, args: [app] }];
  if (platform === 'darwin') {
    // `open` exits non-zero when the browser is not installed, so try each in turn.
    return ['Google Chrome', 'Microsoft Edge', 'Chromium', 'Brave Browser']
      .map(name => ({ command: 'open', args: ['-na', name, '--args', app], waitForExit: true }));
  }
  if (platform === 'win32') {
    const roots = [env.PROGRAMFILES, env['PROGRAMFILES(X86)'], env.LOCALAPPDATA].filter((root): root is string => Boolean(root));
    const installed = roots.flatMap(root => [
      join(root, 'Google', 'Chrome', 'Application', 'chrome.exe'),
      join(root, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
    ]).filter(path => existsSync(path));
    // Edge ships with Windows, so `start msedge` is the last resort.
    return [...installed.map(command => ({ command, args: [app] })),
      { command: 'cmd', args: ['/c', 'start', '""', 'msedge', `"${app}"`], waitForExit: true, verbatim: true }];
  }
  return ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'microsoft-edge', 'brave-browser']
    .map(command => ({ command, args: [app] }));
}

function run({ command, args, waitForExit, verbatim }: LaunchCandidate) {
  return new Promise<boolean>(resolve => {
    // Never inherit stdio: stdout carries the MCP protocol.
    const child = spawn(command, args, { detached: !waitForExit, stdio: 'ignore', windowsVerbatimArguments: verbatim });
    child.once('error', () => resolve(false));
    if (waitForExit) child.once('exit', code => resolve(code === 0));
    else child.once('spawn', () => { child.unref(); resolve(true); });
  });
}

/** Open `url` in a Chromium app window. Resolves with the command used, or throws when none worked. */
export async function launchBrowser(url: string) {
  for (const candidate of launchCandidates(url)) {
    if (await run(candidate)) return candidate.command;
  }
  throw new Error('Could not find Chrome, Edge or Chromium to open openMarkdown. '
    + 'Set OPENMARKDOWN_BROWSER to the browser executable, or open the editor yourself.');
}
