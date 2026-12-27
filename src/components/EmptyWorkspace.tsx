import { FileText, PanelLeftOpen, Plus } from 'lucide-react';
import Button from './ui/Button';

type Props = { onStart: () => void; onBrowse: () => void };

/** The editor area while folders or drafts are open but no document is. */
export default function EmptyWorkspace({ onStart, onBrowse }: Props) {
  return <div className="grid min-h-0 flex-1 place-items-center overflow-y-auto p-6 text-center">
    <div>
      <span className="mx-auto grid size-11 place-items-center rounded-xl border border-border bg-bg text-muted"><FileText className="size-5" aria-hidden="true"/></span>
      <h1 className="mt-4 text-base font-semibold tracking-tight">Choose a file to edit</h1>
      <p className="mt-1 max-w-72 text-[13px] text-muted">Pick a document from the sidebar, or start something new.</p>
      <div className="mt-4 flex justify-center gap-2">
        <Button className="md:hidden" onClick={onBrowse}><PanelLeftOpen aria-hidden="true"/>Browse files</Button>
        <Button variant="primary" onClick={onStart}><Plus aria-hidden="true"/>New</Button>
      </div>
    </div>
  </div>;
}
