import { ArrowRight, BookOpenText } from 'lucide-react';
import { kindIcons } from './templateIcons';
import Button from './ui/Button';
import { Dialog, DialogContent } from './ui/Dialog';
import { guides } from '../content/guides';
import { templateIds, templates } from '../content/templates';
import type { TemplateId } from '../content/templates';

type Props = {
  open: boolean;
  /** Lessons with a practice document that is still open. */
  started: ReadonlySet<TemplateId>;
  onStart: (guide: TemplateId) => void;
  /** Open the guide as a document instead. */
  onRead: () => void;
  onClose: () => void;
};

/** Choose what to learn. Each lesson opens a practice document with a GuideBar above it. */
export default function GuideDialog({ open, started, onStart, onRead, onClose }: Props) {
  return <Dialog open={open} onOpenChange={next => { if (!next) onClose(); }}>
    <DialogContent title="Interactive guide" description="Pick what you want to write. You learn by fixing a practice file, step by step."
      footer={<Button onClick={onRead}><BookOpenText aria-hidden="true"/>Read it as a document</Button>}>
      <ul role="list" className="grid gap-2">
        {templateIds.map(id => {
          const Icon = kindIcons[id];
          return <li key={id}>
            <button type="button" onClick={() => onStart(id)} className="group flex w-full cursor-pointer items-center gap-3.5 rounded-xl border border-border px-3.5 py-3 text-left transition-colors hover:bg-hover">
              <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-hover text-ink"><Icon className="size-4.5" aria-hidden="true"/></span>
              <span className="min-w-0 flex-1">
                <span className="block font-medium">{id === 'document' ? 'The editor' : templates[id].label}</span>
                <span className="block text-[13px] leading-snug text-muted">{guides[id].summary}</span>
              </span>
              <span className="shrink-0 text-xs text-muted">{started.has(id) ? 'Continue' : `${guides[id].steps.length} steps`}</span>
              <ArrowRight className="size-4 shrink-0 text-muted transition-transform group-hover:translate-x-0.5" aria-hidden="true"/>
            </button>
          </li>;
        })}
      </ul>
    </DialogContent>
  </Dialog>;
}
