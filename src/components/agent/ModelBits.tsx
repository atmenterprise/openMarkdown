import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { KeyRound, Send, Square, TriangleAlert } from 'lucide-react';
import Button from '../ui/Button';
import { providerName } from '../../lib/ai/providers';
import type { Components } from 'react-markdown';
import type { RequestState } from '../../hooks/useModelRequest';
import type { Connection } from '../../lib/ai/types';

/** Pieces shared by the Assist and Test tabs. */

// A model repeats what it was sent if a document tells it to. Loading an image it names would leak that text through the address.
const safeComponents: Components = {
  img: ({ alt, src }) => <span className="text-muted">[Image{alt ? `: ${alt}` : ''}{typeof src === 'string' ? ` (${src})` : ''}]</span>,
  a: ({ children, href }) => <a href={href} target="_blank" rel="noreferrer noopener" title={href}>{children}</a>,
};

export function ModelMarkdown({ children }: { children: string }) {
  return <div className="markdown-preview text-[13px]"><ReactMarkdown remarkPlugins={[remarkGfm]} components={safeComponents}>{children}</ReactMarkdown></div>;
}

export function ConnectPrompt({ purpose, onConnect }: { purpose: string; onConnect: () => void }) {
  return <div className="flex flex-col items-center gap-2 px-4 py-10 text-center">
    <span className="mb-1 grid size-10 place-items-center rounded-xl border border-border bg-bg text-muted"><KeyRound className="size-4" aria-hidden="true"/></span>
    <h3 className="text-sm font-medium">Connect a model</h3>
    <p className="max-w-64 text-[13px] text-muted">{purpose} Bring your own key from Claude, OpenAI or a compatible service.</p>
    <Button variant="primary" className="mt-2" onClick={onConnect}>Connect</Button>
  </div>;
}

/** The send button with a plain statement of what goes where. */
export function SendRow({ connection, label, sending, running, disabled, onSend, onStop, onConnect }: {
  connection: Connection; label: string; /** Names of everything the request contains. */ sending: string[]; running: boolean; disabled: boolean;
  onSend: () => void; onStop: () => void; onConnect: () => void;
}) {
  return <div className="grid gap-2">
    {running
      ? <Button onClick={onStop}><Square aria-hidden="true"/>Stop</Button>
      : <Button variant="primary" disabled={disabled} onClick={onSend}><Send aria-hidden="true"/>{label}</Button>}
    <p className="text-[11px] leading-relaxed text-muted [overflow-wrap:anywhere]">
      Sends {sending.join(', ')} to {providerName(connection)} ·{' '}
      <button type="button" onClick={onConnect} title="Change model" className="cursor-pointer text-left text-ink underline underline-offset-2">{connection.model}</button>
    </p>
  </div>;
}

export function RequestProblem({ state }: { state: RequestState }) {
  const message = state.status === 'failed' ? state.message
    : state.status === 'stopped' ? 'Stopped.'
      : state.status === 'done' && state.result.outcome === 'cut-short' ? 'The reply was cut short, so it may be missing its end.'
        : state.status === 'done' && state.result.outcome === 'refused' ? 'The model declined this request. Rephrase it, or choose another model.' : '';
  return message && <p role="alert" className="flex gap-2 rounded-lg border border-warning/30 bg-warning/8 px-3 py-2 text-[13px]">
    <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true"/><span className="min-w-0 [overflow-wrap:anywhere]">{message}</span>
  </p>;
}

export function ReplyFacts({ state }: { state: RequestState }) {
  if (state.status !== 'done') return null;
  const { model, inputTokens, outputTokens } = state.result;
  return <p className="text-[11px] text-muted tabular-nums [overflow-wrap:anywhere]">
    {[model, `${state.seconds.toFixed(1)} s`, inputTokens !== undefined && `${inputTokens.toLocaleString()} tokens in`, outputTokens !== undefined && `${outputTokens.toLocaleString()} out`].filter(Boolean).join(' · ')}
  </p>;
}
