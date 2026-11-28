import { useEffect, useRef, useState } from 'react';
import { defaultBridgePort, parseBridgePort } from '../lib/agentBridge';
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

export default function AgentBridgeDialog({ open, status, port, onEnable, onDisable, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [portText, setPortText] = useState(String(port ?? defaultBridgePort));
  const chosenPort = parseBridgePort(portText);

  useEffect(() => {
    const element = dialog.current;
    if (!open || !element) return;
    element.showModal();
    return () => element.close();
  }, [open]);

  return <dialog ref={dialog} className="legal-dialog agent-dialog" aria-labelledby="agent-title" onCancel={onClose}>
    <div className="legal-dialog-header">
      <div><span className="legal-eyebrow">OPENMARKDOWN</span><h2 id="agent-title">Agent bridge</h2></div>
      <button type="button" className="legal-close" aria-label="Close agent bridge" onClick={onClose}>×</button>
    </div>
    <div className="legal-dialog-content">
      <p>Let coding agents such as Claude Code, Codex CLI and Cursor read the document you have open, rewrite your selection, scroll to a section and open new tabs. They connect through <strong>openmarkdown-mcp</strong>, a small program running on your own computer.</p>
      <p className="agent-status" data-status={status} role="status"><i/>{statusText[status]}</p>
      <h3>1. Add the MCP server to your agent</h3>
      <pre>claude mcp add --transport stdio openmarkdown -- npx -y @appsthatmatter/openmarkdown-mcp</pre>
      <pre>codex mcp add openmarkdown -- npx -y @appsthatmatter/openmarkdown-mcp</pre>
      <h3>2. Turn the bridge on</h3>
      <p>openMarkdown then connects to <code>ws://127.0.0.1:{chosenPort ?? defaultBridgePort}</code> whenever the agent is running. Your browser may ask once to allow access to apps on this device.</p>
      <label>Port <input inputMode="numeric" value={portText} aria-invalid={!chosenPort} onChange={event => setPortText(event.target.value)}/></label>
      <h3>Privacy</h3>
      <p>Documents go only to the program on your computer, and from there to the agent you run, which may send them to its AI provider. Turn the bridge off when you don’t need it.</p>
    </div>
    <div className="legal-dialog-footer">
      {port
        ? <button type="button" className="button" onClick={onDisable}>Turn off</button>
        : <button type="button" className="button primary" disabled={!chosenPort} onClick={() => chosenPort && onEnable(chosenPort)}>Turn on</button>}
    </div>
  </dialog>;
}
