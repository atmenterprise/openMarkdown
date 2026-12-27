import { useId, useLayoutEffect, useRef, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { fieldClass } from './ui/field';
import { cn } from '../lib/cn';
import { readFrontmatter, setFrontmatterField } from '../lib/frontmatter';
import { maxCompatibilityLength, maxDescriptionLength, skillNameProblem } from '../lib/skillChecks';
import type { FocusEvent, KeyboardEvent } from 'react';
import type { TextEdit } from '../lib/frontmatter';

type FieldSpec = { key: string; label: string; required?: boolean; multiline?: boolean; limit?: number; placeholder?: string; problem?: (value: string) => string | null };

const fields: Record<'skill' | 'subagent', FieldSpec[]> = {
  skill: [
    { key: 'name', label: 'Name', required: true, problem: skillNameProblem },
    { key: 'description', label: 'Description', required: true, multiline: true, limit: maxDescriptionLength, placeholder: 'What it does, and when an agent should use it' },
    { key: 'license', label: 'License', placeholder: 'Optional, for example MIT' },
    { key: 'compatibility', label: 'Compatibility', limit: maxCompatibilityLength, placeholder: 'Optional, for example Requires git and Python 3' },
    { key: 'allowed-tools', label: 'Allowed tools', placeholder: 'Optional, for example Read Bash(git:*)' },
  ],
  subagent: [
    { key: 'name', label: 'Name', required: true, problem: skillNameProblem },
    { key: 'description', label: 'Description', required: true, multiline: true, limit: maxDescriptionLength, placeholder: 'What it is good at, and when work should go to it' },
    { key: 'tools', label: 'Tools', placeholder: 'Optional; all tools when empty' },
    { key: 'model', label: 'Model', placeholder: 'Optional, for example inherit' },
  ],
};

function DetailField({ spec, value, onCommit }: { spec: FieldSpec; value: unknown; onCommit: (value: string) => void }) {
  const id = useId();
  // Typing stays local until the field is left, so each change is one undoable edit of the document.
  const [draft, setDraft] = useState<string | null>(null);
  const structured = value !== null && typeof value === 'object';
  const text = draft ?? (value === null || value === undefined ? '' : structured ? 'Set as a list; edit it in the text below' : String(value));
  const problem = structured ? null : spec.problem && (text || spec.required) ? spec.problem(text) : spec.limit && text.length > spec.limit ? `Use at most ${spec.limit} characters.` : null;
  const commit = () => {
    if (draft === null) return;
    if (draft.trim() !== String(value ?? '')) onCommit(draft.trim());
    setDraft(null);
  };
  // Commits run a moment later, by when another field may have changed the document, so always use the latest one.
  const latestCommit = useRef(commit);
  useLayoutEffect(() => { latestCommit.current = commit; });
  /** Applying an edit moves focus to the editor and back, so wait until the browser has settled where focus is. */
  const commitSoon = () => { setTimeout(() => latestCommit.current(), 0); };
  const onBlur = (event: FocusEvent<HTMLElement>) => {
    const field = event.currentTarget;
    // Focus that came straight back was another field's edit, not the user leaving: keep what they are typing.
    setTimeout(() => { if (document.activeElement !== field) latestCommit.current(); }, 0);
  };
  const shared = {
    id, value: text, disabled: structured, placeholder: spec.placeholder, spellCheck: spec.multiline, 'aria-invalid': Boolean(problem), 'aria-describedby': `${id}-note`,
    onBlur,
    onKeyDown: (event: KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      if (event.key === 'Enter' && !event.nativeEvent.isComposing) { event.preventDefault(); commitSoon(); }
      if (event.key === 'Escape') setDraft(null);
    },
  };
  return <div className="grid items-start gap-x-3 gap-y-1 sm:grid-cols-[6.5rem_1fr]">
    <label htmlFor={id} className="pt-1.5 text-xs text-muted">{spec.label}</label>
    <div className="min-w-0">
      {spec.multiline
        ? <textarea {...shared} rows={3} onChange={event => setDraft(event.target.value.replace(/\s*\n\s*/g, ' '))} className={cn(fieldClass, 'block resize-y py-1.5 leading-relaxed')}/>
        : <input {...shared} onChange={event => setDraft(event.target.value)} className={cn(fieldClass, 'h-8', spec.key === 'name' && 'font-mono')}/>}
      <p id={`${id}-note`} className={cn('text-[11px]', problem ? 'mt-1 text-red-600 dark:text-red-400' : 'text-muted', !problem && !spec.multiline && 'sr-only')}>
        {problem ?? (spec.limit && !structured ? `${text.length} of ${spec.limit} characters` : '')}
      </p>
    </div>
  </div>;
}

type Props = {
  kind: 'skill' | 'subagent';
  source: string;
  open: boolean;
  onToggle: () => void;
  onEdit: (edit: TextEdit) => void;
  onReveal: (offset: number) => void;
};

/** A form over the document's frontmatter. The text below stays the source of truth. */
export default function SkillDetails({ kind, source, open, onToggle, onEdit, onReveal }: Props) {
  const contentId = useId();
  const front = readFrontmatter(source);
  return <section aria-label={kind === 'skill' ? 'Skill details' : 'Subagent details'} data-commit-on-save="" className="flex min-h-8 flex-col border-b border-border bg-surface">
    <button type="button" aria-expanded={open} aria-controls={open ? contentId : undefined} onClick={onToggle}
      className="flex h-8 w-full shrink-0 cursor-pointer items-center gap-1.5 px-3 text-left text-xs font-medium text-muted hover:text-ink">
      <ChevronRight className={cn('size-3.5 transition-transform', open && 'rotate-90')} aria-hidden="true"/>
      {kind === 'skill' ? 'Skill details' : 'Subagent details'}
      {!open && typeof front?.data?.name === 'string' && <span className="min-w-0 truncate font-mono font-normal">{front.data.name}</span>}
    </button>
    {open && <div id={contentId} className="max-h-[45vh] min-h-0 overflow-y-auto px-3 pt-1 pb-3">
      {front?.error
        ? <p className="text-[13px] text-muted">These details are not valid YAML, so the form is off until the text is fixed. <button type="button" onClick={() => onReveal(front.error!.offset)} className="cursor-pointer font-medium text-ink underline underline-offset-2">Go to the problem</button></p>
        : <div className="grid gap-2">{fields[kind].map(spec => <DetailField key={spec.key} spec={spec} value={front?.data?.[spec.key]} onCommit={value => {
          const edit = setFrontmatterField(source, spec.key, value, { removeEmpty: !spec.required });
          if (edit) onEdit(edit);
        }}/>)}</div>}
    </div>}
  </section>;
}
