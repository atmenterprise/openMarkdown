import { useEffect, useId, useMemo, useState } from 'react';
import { Check, TriangleAlert } from 'lucide-react';
import Button from '../ui/Button';
import { fieldClass } from '../ui/field';
import { ConnectPrompt, ModelMarkdown, ReplyFacts, RequestProblem, SendRow } from './ModelBits';
import { assistActions, assistRequest, cleanReplacement } from '../../content/assistPrompts';
import { useModelRequest } from '../../hooks/useModelRequest';
import { cn } from '../../lib/cn';
import { setFrontmatterField } from '../../lib/frontmatter';
import { diffLines, newHosts } from '../../lib/lineDiff';
import type { AssistAction, AssistTarget } from '../../content/assistPrompts';
import type { DocumentKind } from '../../lib/agentDocs';
import type { Connection } from '../../lib/ai/types';
import type { TextEdit, TextRange } from '../../lib/frontmatter';
import type { DiffLine } from '../../lib/lineDiff';

type Props = {
  kind: DocumentKind;
  name: string;
  source: string;
  connection: Connection | null;
  getSelection: () => TextRange | null;
  onConnect: () => void;
  /** Put an accepted change into the document as one undoable edit. */
  onApply: (edit: TextEdit) => void;
};
type Sent = { target: AssistTarget; source: string; range: TextRange };

const context = 2;

/** Changed lines with a little context; long unchanged stretches collapse to one row. */
function DiffView({ lines }: { lines: DiffLine[] }) {
  const near = new Set<number>();
  lines.forEach((line, index) => {
    if (line.type !== 'same') for (let offset = -context; offset <= context; offset++) near.add(index + offset);
  });
  return <div className="max-h-[50vh] overflow-auto rounded-lg border border-border bg-bg font-mono text-xs leading-relaxed" role="group" aria-label="Proposed changes" tabIndex={0}>
    {lines.map((line, index) => {
      if (!near.has(index)) return near.has(index - 1) || index === 0 ? <div key={index} className="bg-code px-2 text-center text-muted">…</div> : null;
      return <div key={index} className={cn('flex gap-1.5 px-2 whitespace-pre-wrap [overflow-wrap:anywhere]', line.type === 'add' && 'bg-success/12', line.type === 'remove' && 'bg-red-500/10 text-muted')}>
        <span className="w-2 shrink-0 select-none" aria-hidden="true">{line.type === 'add' ? '+' : line.type === 'remove' ? '−' : ''}</span>
        <span className="min-w-0"><span className="sr-only">{line.type === 'add' ? 'Added: ' : line.type === 'remove' ? 'Removed: ' : ''}</span>{line.text || '\u200b'}</span>
      </div>;
    })}
  </div>;
}

export default function AssistTab({ kind, name, source, connection, getSelection, onConnect, onApply }: Props) {
  const id = useId();
  const [action, setAction] = useState<AssistAction>('improve');
  const [instruction, setInstruction] = useState('');
  const [selection, setSelection] = useState<TextRange | null>(null);
  const [onlySelection, setOnlySelection] = useState(false);
  const [sent, setSent] = useState<Sent | null>(null);
  const [applied, setApplied] = useState(false);
  const { state, run, stop, reset } = useModelRequest();

  useEffect(() => {
    const update = () => {
      const current = getSelection();
      setSelection(previous => {
        const next = current && current.end > current.start ? current : null;
        return previous?.start === next?.start && previous?.end === next?.end ? previous : next;
      });
    };
    update();
    document.addEventListener('selectionchange', update);
    return () => document.removeEventListener('selectionchange', update);
  }, [getSelection]);

  const hasDescription = kind === 'skill' || kind === 'subagent';
  const { needsText } = assistActions[action];
  const canSelect = action !== 'review' && action !== 'description' && action !== 'draft';
  const range = canSelect && onlySelection ? selection : null;

  const send = () => {
    if (!connection) return;
    const { target, system, message } = assistRequest({ action, kind, name, source, instruction, selection: range ? source.slice(range.start, range.end) : undefined });
    setSent({ target, source, range: range ?? { start: 0, end: source.length } });
    setApplied(false);
    void run(connection, { system, messages: [{ role: 'user', content: message }] });
  };

  const complete = state.status === 'done' && state.result.outcome === 'complete' && Boolean(state.text.trim());
  /** The accepted reply as an edit of the text it was written for. */
  const proposal = useMemo(() => {
    if (!complete || !sent || sent.target === 'review') return null;
    const edit: TextEdit | null = sent.target === 'description'
      ? setFrontmatterField(sent.source, 'description', state.status === 'done' ? state.text.replace(/\s+/g, ' ').trim().replace(/^description:\s*/i, '').replace(/^"(.*)"$/, '$1') : '')
      : { ...sent.range, text: cleanReplacement(state.status === 'done' ? state.text : '', sent.source.slice(sent.range.start, sent.range.end)) };
    if (!edit) return { edit: null, lines: [], hosts: [] };
    const next = sent.source.slice(0, edit.start) + edit.text + sent.source.slice(edit.end);
    return next === sent.source ? { edit: null, lines: [], hosts: [] } : { edit, lines: diffLines(sent.source, next), hosts: newHosts(sent.source, next) };
  }, [complete, sent, state]);

  if (!connection) return <ConnectPrompt purpose="Get help drafting, improving and reviewing this document." onConnect={onConnect}/>;
  const running = state.status === 'running';
  const changed = sent !== null && sent.source !== source;

  return <div className="grid gap-4 p-3">
    <fieldset disabled={running}>
      <legend className="sr-only">What should the model do?</legend>
      <div className="grid grid-cols-2 gap-1.5">
        {(Object.keys(assistActions) as AssistAction[]).filter(item => item !== 'description' || hasDescription).map(item => <label key={item}
          className={cn('cursor-pointer rounded-lg border border-border px-2.5 py-2 transition-colors hover:bg-hover has-focus-visible:ring-2 has-focus-visible:ring-ink/30', action === item && 'border-ink bg-hover')}>
          <input type="radio" name={`${id}-action`} checked={action === item} onChange={() => setAction(item)} className="sr-only"/>
          <span className="block text-[13px] font-medium">{assistActions[item].label}</span>
          <span className="block text-[11px] leading-snug text-muted">{assistActions[item].hint}</span>
        </label>)}
      </div>
    </fieldset>

    <label className="grid gap-1.5 text-xs text-muted">{needsText ? action === 'draft' ? 'Brief' : 'Instruction' : 'Anything to add? (optional)'}
      <textarea value={instruction} rows={needsText ? 4 : 2} placeholder={needsText} onChange={event => setInstruction(event.target.value)}
        onKeyDown={event => { if (event.key === 'Enter' && (event.metaKey || event.ctrlKey) && !running && !(needsText && !instruction.trim())) { event.preventDefault(); send(); } }}
        className={cn(fieldClass, 'resize-y py-2 leading-relaxed')}/>
    </label>
    {canSelect && <label className={cn('flex items-start gap-2 text-[13px]', !selection && 'text-muted')}>
      <input type="checkbox" className="mt-0.5" checked={onlySelection && Boolean(selection)} disabled={!selection || running} onChange={event => setOnlySelection(event.target.checked)}/>
      <span>Change only the selected text{selection ? ` (${(selection.end - selection.start).toLocaleString()} characters)` : <span className="block text-xs">Select text in the editor to use this.</span>}</span>
    </label>}

    <SendRow connection={connection} label={assistActions[action].label} sending={[`${name} (whole document)`]} running={running} disabled={Boolean(needsText && !instruction.trim())}
      onSend={send} onStop={stop} onConnect={onConnect}/>

    {state.status !== 'idle' && <section aria-label="Reply" className="grid gap-3 border-t border-border pt-4">
      {running && !state.text && <p className="text-[13px] text-muted" role="status">Waiting for the model…</p>}
      <RequestProblem state={state}/>
      {state.text && !proposal && (sent?.target === 'review'
        ? <ModelMarkdown>{state.text}</ModelMarkdown>
        : <pre className="max-h-[50vh] overflow-auto rounded-lg border border-border bg-bg p-2.5 font-mono text-xs leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]" tabIndex={0}>{state.text}</pre>)}
      {proposal && (applied
        ? <p role="status" className="flex items-center gap-1.5 text-[13px]"><Check className="size-4 text-success" aria-hidden="true"/>Applied. Undo in the editor to take it back.</p>
        : !proposal.edit ? <p role="status" className="text-[13px] text-muted">The model suggested no changes.</p> : <>
          <DiffView lines={proposal.lines}/>
          {proposal.hosts.length > 0 && <p className="flex gap-2 text-xs"><TriangleAlert className="mt-px size-3.5 shrink-0 text-warning" aria-hidden="true"/>
            <span className="min-w-0 [overflow-wrap:anywhere]">Adds links or images from {proposal.hosts.join(', ')}. Check that you trust them.</span></p>}
          {changed && <p className="text-xs text-muted">The document has changed since you asked, so this can no longer be applied. Ask again.</p>}
          <div className="flex gap-2">
            <Button variant="primary" disabled={changed} onClick={() => { setApplied(true); onApply(proposal.edit!); }}>Apply</Button>
            <Button onClick={reset}>Discard</Button>
          </div>
        </>)}
      <ReplyFacts state={state}/>
    </section>}
  </div>;
}
