import { useId, useMemo, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import Button from '../ui/Button';
import { fieldClass } from '../ui/field';
import { ConnectPrompt, ModelMarkdown, ReplyFacts, RequestProblem, SendRow } from './ModelBits';
import { testSystemPrompt } from '../../content/assistPrompts';
import { useModelRequest } from '../../hooks/useModelRequest';
import { fillVariables, findVariables } from '../../lib/agentDocs';
import { cn } from '../../lib/cn';
import { documentBody } from '../../lib/frontmatter';
import type { DocumentKind } from '../../lib/agentDocs';
import type { Connection } from '../../lib/ai/types';

export type CompanionFile = { /** Relative to the document. */ path: string; read: () => Promise<string> };
type Props = {
  kind: DocumentKind;
  name: string;
  source: string;
  connection: Connection | null;
  /** Text files that belong to the skill and can be sent along. */
  files: CompanionFile[];
  onConnect: () => void;
};

export default function TestTab({ kind, name, source, connection, files, onConnect }: Props) {
  const id = useId();
  const [values, setValues] = useState<Record<string, string>>({});
  const [message, setMessage] = useState('');
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set());
  const [asSystem, setAsSystem] = useState(kind !== 'prompt' && kind !== 'document' || /system/i.test(name));
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const { state, run, stop } = useModelRequest();
  const body = useMemo(() => documentBody(source), [source]);
  const isPrompt = kind === 'prompt' || kind === 'document';
  const variables = useMemo(() => isPrompt ? findVariables(body) : [], [body, isPrompt]);
  const included = files.filter(file => chosen.has(file.path));
  const missing = variables.filter(variable => !values[variable]?.trim());
  const ready = Boolean(body.trim()) && !missing.length && (!asSystem || Boolean(message.trim()));

  const send = async () => {
    if (!connection || !ready) return;
    setError('');
    setCopied(false);
    const filled = isPrompt ? fillVariables(body, values) : body;
    try {
      const attachments = await Promise.all(included.map(async file => ({ path: file.path, content: await file.read() })));
      void run(connection, asSystem
        ? { system: testSystemPrompt(kind, filled, attachments), messages: [{ role: 'user', content: message.trim() }] }
        : { messages: [{ role: 'user', content: filled.trim() }] });
    } catch {
      setError('One of the files could not be read. Reload the folder and try again.');
    }
  };

  if (!connection) return <ConnectPrompt purpose="Try this document on a sample request and see the reply." onConnect={onConnect}/>;
  const running = state.status === 'running';

  return <div className="grid gap-4 p-3">
    {isPrompt && <label className="flex items-start gap-2 text-[13px]"><input type="checkbox" className="mt-0.5" checked={asSystem} onChange={event => setAsSystem(event.target.checked)}/>
      <span>Use as a system prompt<span className="block text-xs text-muted">Then type a message for it to answer.</span></span></label>}
    {variables.map(variable => <label key={variable} className="grid gap-1.5 font-mono text-xs text-muted">{`{{${variable}}}`}
      <textarea rows={2} value={values[variable] ?? ''} onChange={event => setValues(current => ({ ...current, [variable]: event.target.value }))} className={cn(fieldClass, 'resize-y py-1.5 font-sans leading-relaxed')}/>
    </label>)}
    {asSystem && <label className="grid gap-1.5 text-xs text-muted">Sample request
      <textarea rows={4} value={message} onChange={event => setMessage(event.target.value)} placeholder="Something a user would really ask"
        onKeyDown={event => { if (event.key === 'Enter' && (event.metaKey || event.ctrlKey) && !running) { event.preventDefault(); void send(); } }}
        className={cn(fieldClass, 'resize-y py-2 leading-relaxed')}/>
    </label>}
    {kind === 'skill' && files.length > 0 && <fieldset className="grid gap-1.5">
      <legend className="mb-1.5 text-xs text-muted">Include files</legend>
      {files.map((file, index) => <label key={file.path} htmlFor={`${id}-${index}`} className="flex items-start gap-2 text-[13px]">
        <input id={`${id}-${index}`} type="checkbox" className="mt-0.5" checked={chosen.has(file.path)} onChange={() => setChosen(current => {
          const next = new Set(current);
          if (!next.delete(file.path)) next.add(file.path);
          return next;
        })}/><span className="min-w-0 [overflow-wrap:anywhere]">{file.path}</span>
      </label>)}
    </fieldset>}

    <SendRow connection={connection} label="Run test" sending={[name, ...included.map(file => file.path), ...(asSystem ? ['your request'] : []), ...(variables.length ? ['the values above'] : [])]}
      running={running} disabled={!ready} onSend={() => void send()} onStop={stop} onConnect={onConnect}/>
    {!isPrompt && <p className="text-xs text-muted">This is one reply that uses the {kind === 'skill' ? 'skill’s' : 'document’s'} text. Scripts and tools do not run{kind === 'skill' ? ', and it does not show whether an agent would pick the skill by itself' : ''}.</p>}
    {error && <p role="alert" className="text-[13px] text-red-600 dark:text-red-400">{error}</p>}

    {state.status !== 'idle' && <section aria-label="Reply" className="grid gap-3 border-t border-border pt-4">
      {running && !state.text && <p className="text-[13px] text-muted" role="status">Waiting for the model…</p>}
      <RequestProblem state={state}/>
      {state.text && <ModelMarkdown>{state.text}</ModelMarkdown>}
      {state.text && !running && <Button className="justify-self-start" onClick={() => void navigator.clipboard.writeText(state.text).then(() => setCopied(true), () => {})}>
        {copied ? <Check aria-hidden="true"/> : <Copy aria-hidden="true"/>}{copied ? 'Copied' : 'Copy reply'}
      </Button>}
      <ReplyFacts state={state}/>
    </section>}
  </div>;
}
