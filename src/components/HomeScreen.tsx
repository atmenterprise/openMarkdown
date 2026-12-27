import { ArrowRight, ArrowUpRight, BookOpenText, FileText, Folder, FolderOpen, KeyRound, Palette, Sparkles, Upload } from 'lucide-react';
import Brand from './Brand';
import { kindIcons } from './templateIcons';
import Button from './ui/Button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from './ui/DropdownMenu';
import { templateIds, templates } from '../content/templates';
import { cn } from '../lib/cn';
import { detectKind, documentLabel, kindLabels } from '../lib/agentDocs';
import { supportLabel, supportUrl } from '../lib/siteRoutes';
import type { ReactNode } from 'react';
import type { LegalSection } from './LegalDialog';
import type { TemplateId } from '../content/templates';
import type { MarkdownTab } from '../types';

type Props = {
  /** Saved documents, the one the user last worked on first. */
  recent: MarkdownTab[];
  importing: boolean;
  /** The connected model, if any. */
  modelName: string | undefined;
  /** Menu items that switch the color theme. */
  themeItems: ReactNode;
  onCreate: (template: TemplateId) => void;
  onOpenFiles: () => void;
  onOpenFolder: () => void;
  onOpenGuide: () => void;
  onSelect: (id: string) => void;
  /** Absent when the workspace would be empty. */
  onOpenWorkspace?: () => void;
  onConnectModel: () => void;
  onLegal: (section: LegalSection) => void;
};

const card = 'group flex h-full w-full cursor-pointer rounded-2xl border border-border bg-surface text-left shadow-xs transition hover:-translate-y-0.5 hover:border-ink/25 hover:shadow-soft';
const footerLink = 'cursor-pointer rounded-sm transition-colors hover:text-ink';

/** What a skill looks like on disk. Decoration: the card's text says the same. */
function SkillPreview() {
  const row = 'flex items-center gap-2';
  return <span aria-hidden="true" className="mt-auto block w-full overflow-hidden rounded-xl border border-border bg-bg font-mono text-xs text-muted max-lg:hidden">
    <span className="block space-y-2 border-b border-border px-4 py-3">
      <span className={row}><FolderOpen className="size-3.5"/>pdf-forms</span>
      <span className={`${row} pl-5 text-ink`}><FileText className="size-3.5"/>SKILL.md</span>
      <span className={`${row} pl-5`}><Folder className="size-3.5"/>references</span>
      <span className={`${row} pl-5`}><Folder className="size-3.5"/>scripts</span>
    </span>
    <span className="block space-y-1.5 px-4 py-3">
      <span className="block"><span className="text-accent-ink">name:</span> pdf-forms</span>
      <span className="block truncate"><span className="text-accent-ink">description:</span> Fills in PDF forms. Use when…</span>
    </span>
  </span>;
}

/** The start page: a full screen of its own, shown before the workspace. */
export default function HomeScreen({ recent, importing, modelName, themeItems, onCreate, onOpenFiles, onOpenFolder, onOpenGuide, onSelect, onOpenWorkspace, onConnectModel, onLegal }: Props) {
  return <div className="flex min-w-0 flex-1 flex-col overflow-y-auto bg-bg">
    <header className="flex h-16 shrink-0 items-center justify-between gap-3 px-4 sm:px-8">
      {/* The page shows the logo itself just below, so only the name goes here. */}
      <Brand mark={false}/>
      <div className="flex items-center gap-1">
        <Button variant="subtle" onClick={onConnectModel} aria-label={modelName ? `Connected model: ${modelName}` : 'Connect a model'} className="max-sm:w-8 max-sm:px-0">
          <KeyRound aria-hidden="true"/><span className="max-w-44 truncate max-sm:hidden">{modelName ?? 'Connect a model'}</span>
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild><Button variant="subtle" size="icon" aria-label="Color theme"><Palette aria-hidden="true"/></Button></DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="min-w-44">{themeItems}</DropdownMenuContent>
        </DropdownMenu>
        {onOpenWorkspace && <Button className="ml-1" onClick={onOpenWorkspace}>Open workspace<ArrowRight className="max-sm:hidden" aria-hidden="true"/></Button>}
      </div>
    </header>

    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center px-5 pt-4 pb-10 sm:px-8">
      <div className="flex flex-col items-center text-center">
        <img src="./favicon.svg?v=2" alt="" className="size-14 rounded-[13px] shadow-soft sm:size-16 sm:rounded-[15px]"/>
        <h1 className="mt-6 text-[32px] leading-tight font-semibold tracking-[-0.03em] text-balance sm:text-5xl">What are you building?</h1>
        <p className="mt-3 max-w-lg text-[15px] leading-relaxed text-balance text-muted sm:text-base">Write, check and test the files that guide AI agents. Pick a starting point and we’ll set up the structure.</p>
      </div>

      <ul role="list" className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-[1.15fr_1fr_1fr] lg:grid-rows-2">
        {templateIds.map(id => {
          const Icon = kindIcons[id];
          const { label, summary } = templates[id];
          if (id === 'skill') return <li key={id} className="sm:col-span-2 lg:col-span-1 lg:row-span-2">
            <button type="button" onClick={() => onCreate(id)} className={`${card} flex-col gap-4 p-5`}>
              <span className="flex w-full items-start gap-4 lg:flex-col">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent text-zinc-900"><Sparkles className="size-5" aria-hidden="true"/></span>
                <span className="min-w-0">
                  <span className="flex items-center gap-1.5 text-base font-semibold tracking-tight">{label}<ArrowRight className="size-4 text-muted transition-transform group-hover:translate-x-0.5" aria-hidden="true"/></span>
                  <span className="mt-1 block text-sm leading-relaxed text-muted">{summary}</span>
                </span>
              </span>
              <SkillPreview/>
            </button>
          </li>;
          return <li key={id}>
            <button type="button" onClick={() => onCreate(id)} className={`${card} gap-4 p-5 lg:flex-col`}>
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-hover text-ink"><Icon className="size-5" aria-hidden="true"/></span>
              <span className="min-w-0">
                <span className="block text-[15px] font-semibold tracking-tight">{label}</span>
                <span className="mt-1 block text-[13px] leading-relaxed text-muted">{summary}</span>
              </span>
            </button>
          </li>;
        })}
      </ul>

      {recent.length > 0 && <section aria-labelledby="recent-documents" className="mt-7">
        <h2 id="recent-documents" className="text-sm font-medium">Pick up where you left off</h2>
        <ul role="list" className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {recent.slice(0, 6).map(tab => {
            const kind = detectKind(tab);
            const Icon = kindIcons[kind];
            return <li key={tab.id} className="min-w-0">
              <button type="button" onClick={() => onSelect(tab.id)} className="flex w-full cursor-pointer items-center gap-3 rounded-xl border border-border bg-surface px-3.5 py-2.5 text-left transition-colors hover:bg-hover">
                <Icon className="size-4 shrink-0 text-muted" aria-hidden="true"/>
                <span className="min-w-0">
                  <span className="block truncate text-[13px] font-medium">{documentLabel(tab)}</span>
                  <span className="block text-xs text-muted">{kindLabels[kind]}</span>
                </span>
              </button>
            </li>;
          })}
        </ul>
      </section>}

      <div className={cn('flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-2xl border border-dashed border-border px-5 py-4', recent.length ? 'mt-7' : 'mt-3')}>
        <p className="text-sm"><span className="font-medium">Already have files?</span> <span className="text-muted">Open them, or drop them anywhere on this page.</span></p>
        <div className="flex flex-wrap gap-2">
          <Button disabled={importing} onClick={onOpenFolder}><FolderOpen aria-hidden="true"/>Open folder</Button>
          <Button disabled={importing} onClick={onOpenFiles}><Upload aria-hidden="true"/>Upload files</Button>
        </div>
      </div>
    </main>

    <footer className="flex shrink-0 flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-border px-5 py-4 text-xs text-muted sm:px-8">
      <p>Free and private. We never receive your files.</p>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <button type="button" className={`${footerLink} inline-flex items-center gap-1.5`} onClick={onOpenGuide}><BookOpenText className="size-3.5" aria-hidden="true"/>Read the short guide</button>
        <button type="button" className={footerLink} onClick={() => onLegal('privacy')}>Privacy</button>
        <button type="button" className={footerLink} onClick={() => onLegal('disclaimer')}>Disclaimer</button>
        <a href={supportUrl} target="_blank" rel="noreferrer" className={`${footerLink} inline-flex items-center gap-1`}>{supportLabel}<ArrowUpRight className="size-3" aria-hidden="true"/></a>
      </div>
    </footer>
  </div>;
}
