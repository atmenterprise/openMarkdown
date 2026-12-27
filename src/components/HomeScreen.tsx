import { BookOpenText, FolderPlus, Upload } from 'lucide-react';
import Button from './ui/Button';
import { kindIcons } from './templateIcons';
import { templateIds, templates } from '../content/templates';
import { detectKind, documentLabel, kindLabels } from '../lib/agentDocs';
import type { TemplateId } from '../content/templates';
import type { MarkdownTab } from '../types';

type Props = {
  tabs: MarkdownTab[];
  importing: boolean;
  onCreate: (template: TemplateId) => void;
  onOpenFiles: () => void;
  onOpenFolder: () => void;
  onOpenGuide: () => void;
  onSelect: (id: string) => void;
};

/** First screen for new visitors, and what remains when no document is open. */
export default function HomeScreen({ tabs, importing, onCreate, onOpenFiles, onOpenFolder, onOpenGuide, onSelect }: Props) {
  return <div className="min-h-0 flex-1 overflow-y-auto">
    <div className="mx-auto w-full max-w-3xl px-5 py-10 sm:px-8 sm:py-16">
      <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">What are you building?</h1>
      <p className="mt-2 max-w-xl text-sm text-muted">Write skills, prompts and instructions for AI agents. Mistakes show up as you type, and you can connect your own model to help write and test.</p>

      <ul role="list" className="mt-8 grid gap-3 sm:grid-cols-2">
        {templateIds.map(id => {
          const Icon = kindIcons[id];
          return <li key={id} className="first:sm:col-span-2">
            <button type="button" onClick={() => onCreate(id)}
              className="flex h-full w-full cursor-pointer items-start gap-3.5 rounded-xl border border-border bg-surface p-4 text-left shadow-xs transition-colors hover:border-muted/50 hover:bg-hover">
              <span className="grid size-9 shrink-0 place-items-center rounded-lg border border-border bg-bg text-ink"><Icon className="size-4" aria-hidden="true"/></span>
              <span className="min-w-0">
                <span className="block text-sm font-medium">{templates[id].label}</span>
                <span className="mt-0.5 block text-[13px] text-muted">{templates[id].summary}</span>
              </span>
            </button>
          </li>;
        })}
      </ul>

      <h2 className="mt-10 text-sm font-medium">Already have files?</h2>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button disabled={importing} onClick={onOpenFolder}><FolderPlus aria-hidden="true"/>Open folder</Button>
        <Button disabled={importing} onClick={onOpenFiles}><Upload aria-hidden="true"/>Upload files</Button>
        <Button variant="subtle" onClick={onOpenGuide}><BookOpenText aria-hidden="true"/>Read the short guide</Button>
      </div>
      <p className="mt-2 text-xs text-muted">Or drop .md, .markdown and .txt files, or whole folders, anywhere in this window.</p>

      {tabs.length > 0 && <>
        <h2 className="mt-10 text-sm font-medium">Open documents</h2>
        <ul role="list" className="mt-2 divide-y divide-border rounded-xl border border-border">
          {tabs.slice(-6).reverse().map(tab => {
            const kind = detectKind(tab);
            const Icon = kindIcons[kind];
            return <li key={tab.id}>
              <button type="button" onClick={() => onSelect(tab.id)} className="flex w-full cursor-pointer items-center gap-2.5 px-3.5 py-2.5 text-left text-[13px] hover:bg-hover">
                <Icon className="size-4 shrink-0 text-muted" aria-hidden="true"/>
                <span className="min-w-0 flex-1 truncate">{documentLabel(tab)}</span>
                <span className="shrink-0 text-xs text-muted">{kindLabels[kind]}</span>
              </button>
            </li>;
          })}
        </ul>
      </>}
    </div>
  </div>;
}
