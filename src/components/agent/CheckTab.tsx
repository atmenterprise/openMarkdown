import { CircleCheck, CircleX, TriangleAlert } from 'lucide-react';
import Button from '../ui/Button';
import { estimateTokens, kindLabels } from '../../lib/agentDocs';
import { documentBody } from '../../lib/frontmatter';
import { maxBodyLines } from '../../lib/skillChecks';
import type { DocumentKind } from '../../lib/agentDocs';
import type { TextEdit } from '../../lib/frontmatter';
import type { Check } from '../../lib/skillChecks';

type Props = {
  kind: DocumentKind;
  source: string;
  checks: Check[];
  onReveal: (offset: number) => void;
  onEdit: (edit: TextEdit) => void;
  /** Absent when the app has nowhere to create the file. */
  onCreateFile?: (path: string) => void;
};

export default function CheckTab({ kind, source, checks, onReveal, onEdit, onCreateFile }: Props) {
  const lines = documentBody(source).trim() ? documentBody(source).trimEnd().split('\n').length : 0;
  return <div className="grid gap-3 p-3">
    {checks.length ? <ul role="list" className="grid gap-2">
      {checks.map(check => {
        const Icon = check.severity === 'error' ? CircleX : TriangleAlert;
        const missing = check.missingFile;
        return <li key={check.id} className="rounded-lg border border-border bg-bg p-3 text-[13px]">
          <p className="flex gap-2">
            <Icon className={check.severity === 'error' ? 'mt-0.5 size-4 shrink-0 text-red-600 dark:text-red-400' : 'mt-0.5 size-4 shrink-0 text-warning'} aria-hidden="true"/>
            <span className="min-w-0 [overflow-wrap:anywhere]"><span className="sr-only">{check.severity === 'error' ? 'Error: ' : 'Suggestion: '}</span>{check.message}</span>
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5 pl-6">
            {check.fix && <Button className="h-7 max-w-full px-2 text-xs" onClick={() => onEdit(check.fix!.edit)}><span className="truncate">{check.fix.label}</span></Button>}
            {missing && onCreateFile && /\.(md|markdown|txt)$/i.test(missing) && <Button className="h-7 px-2 text-xs" onClick={() => onCreateFile(missing)}>Create file</Button>}
            <Button variant="subtle" className="h-7 px-2 text-xs" onClick={() => onReveal(check.offset)}>Go to text</Button>
          </div>
        </li>;
      })}
    </ul> : <p className="flex gap-2 rounded-lg border border-success/30 bg-success/8 p-3 text-[13px]" role="status">
      <CircleCheck className="mt-0.5 size-4 shrink-0 text-success" aria-hidden="true"/>
      {kind === 'document' ? 'No problems found.' : `No problems found in this ${kindLabels[kind].toLowerCase()}.`}
    </p>}
    <p className="text-xs text-muted tabular-nums">
      {kindLabels[kind]} · about {estimateTokens(source).toLocaleString()} tokens · {lines.toLocaleString()}{kind === 'skill' ? ` of ${maxBodyLines}` : ''} lines
    </p>
    <p className="text-xs text-muted">Checks run in your browser. {kind === 'skill' && <>They follow the <a href="https://agentskills.io/specification" target="_blank" rel="noreferrer" className="text-ink underline underline-offset-2">Agent Skills specification</a>.</>}</p>
  </div>;
}
