import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import Button from './ui/Button';
import { Dialog, DialogContent } from './ui/Dialog';
import { cn } from '../lib/cn';
import { defaultBridgePort, parseBridgePort } from '../lib/agentBridge';
import type { ReactNode } from 'react';
import type { BridgeStatus } from '../lib/agentBridge';

type Props = {
  open: boolean;
  status: BridgeStatus;
  port: number | null;
  onEnable: (port: number) => void;
  onDisable: () => void;
  onClose: () => void;
};

const statusText: Record<BridgeStatus, string> = {
  off: 'Off',
  connecting: 'Waiting for openmarkdown-mcp…',
  connected: 'MCP Connected',
  outdated: 'openmarkdown-mcp needs updating',
};
const statusDot: Record<BridgeStatus, string> = {
  off: 'bg-muted/50',
  connecting: 'bg-warning animate-pulse',
  connected: 'bg-success',
  outdated: 'bg-warning',
};
const commands = [
  { agent: 'Claude Code', command: 'claude mcp add --transport stdio openmarkdown -- npx -y @appsthatmatter/openmarkdown-mcp' },
  { agent: 'Codex CLI', command: 'codex mcp add openmarkdown -- npx -y @appsthatmatter/openmarkdown-mcp' },
];

function CommandLine({ agent, command }: { agent: string; command: string }) {
  const [copied, setCopied] = useState(false);
  return <div className="overflow-hidden rounded-lg border border-border bg-code">
    <div className="flex items-center justify-between border-b border-border px-3 py-1.5 text-xs text-muted">
      {agent}
      <Button variant="subtle" size="icon-sm" aria-label={`Copy the ${agent} command`} onClick={() => {
        void navigator.clipboard.writeText(command).then(() => setCopied(true), () => {});
      }}>{copied ? <Check aria-hidden="true"/> : <Copy aria-hidden="true"/>}</Button>
    </div>
    <pre className="overflow-x-auto px-3 py-2.5 font-mono text-xs leading-relaxed whitespace-pre-wrap break-all text-ink">{command}</pre>
  </div>;
}

function Step({ number, title, children }: { number: number; title: string; children: ReactNode }) {
  return <section className="relative mt-6 pl-9">
    <span className="absolute top-0 left-0 grid size-6 place-items-center rounded-full border border-border bg-bg text-xs font-semibold" aria-hidden="true">{number}</span>
    <h3 className="mb-2 font-semibold"><span className="sr-only">{number}. </span>{title}</h3>
    {children}
  </section>;
}

export default function AgentBridgeDialog({ open, status, port, onEnable, onDisable, onClose }: Props) {
  const [portText, setPortText] = useState(String(port ?? defaultBridgePort));
  const chosenPort = parseBridgePort(portText);

  return <Dialog open={open} onOpenChange={next => { if (!next) onClose(); }}>
    <DialogContent eyebrow="openMarkdown" title="Agent bridge" closeLabel="Close agent bridge" className="w-[min(600px,calc(100vw-2rem))]"
      description="Let coding agents such as Claude Code, Codex CLI and Cursor read the document you have open, rewrite your selection, scroll to a section and open new tabs."
      footer={<>
        <span className="mr-auto inline-flex items-center gap-2 text-[13px] font-medium" role="status">
          <i className={cn('size-2 rounded-full', statusDot[status])}/>{statusText[status]}
        </span>
        {port
          ? <Button onClick={onDisable}>Turn off</Button>
          : <Button variant="primary" disabled={!chosenPort} onClick={() => chosenPort && onEnable(chosenPort)}>Turn on</Button>}
      </>}>
      <p className="text-muted">They connect through <strong className="font-medium text-ink">openmarkdown-mcp</strong>, a small program running on your own computer. Edits stay undoable and unsaved, so you can review them before keeping them.</p>
      <Step number={1} title="Add the MCP server to your agent">
        <div className="grid gap-2">{commands.map(item => <CommandLine key={item.agent} {...item}/>)}</div>
      </Step>
      <Step number={2} title="Turn the bridge on">
        <p className="text-muted">openMarkdown then connects to <code className="rounded bg-code px-1 py-0.5 font-mono text-xs text-ink">ws://127.0.0.1:{chosenPort ?? defaultBridgePort}</code> whenever the agent is running. Your browser may ask once to allow access to apps on this device.</p>
        <label className="mt-3 flex items-center gap-3 text-[13px] text-muted">Port
          <input inputMode="numeric" value={portText} aria-invalid={!chosenPort} onChange={event => setPortText(event.target.value)}
            className="h-8 w-24 rounded-md border border-border bg-bg px-2.5 font-mono text-[13px] text-ink outline-none focus:ring-2 focus:ring-ink/20 aria-[invalid=true]:border-red-500"/>
        </label>
      </Step>
      <div className="mt-6 rounded-lg bg-code p-3.5 text-[13px] text-muted">
        <strong className="font-medium text-ink">Privacy.</strong> Documents go only to the program on your computer, and from there to the agent you run, which may send them to its AI provider. Turn the bridge off when you don’t need it.
      </div>
    </DialogContent>
  </Dialog>;
}
