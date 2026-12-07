import { ArrowUpRight, Bot, Coffee, FileText, HardDrive, PanelLeftClose, Plus, ShieldCheck, Upload, X } from 'lucide-react';
import Brand from './Brand';
import DesktopSetupLink from './DesktopSetupLink';
import InstallButton from './InstallButton';
import Button from './ui/Button';
import { Tooltip } from './ui/Tooltip';
import { cn } from '../lib/cn';
import type { LegalSection } from './LegalDialog';
import type { BridgeStatus } from '../lib/agentBridge';
import type { MarkdownTab } from '../types';

type Props = {
  tabs: MarkdownTab[];
  activeId: string | undefined;
  linkedIds: ReadonlySet<string>;
  importing: boolean;
  bridgeStatus: BridgeStatus;
  onSelect: (id: string) => void;
  onRename: (id: string) => void;
  onClose: (id: string) => void;
  onCreate: () => void;
  onOpenFiles: () => void;
  onAgentBridge: () => void;
  onLegal: (section: LegalSection) => void;
  /** Hides the sidebar on wide screens; absent in the small-screen drawer, which closes itself. */
  onCollapse?: () => void;
};

const bridgeBadge: Record<BridgeStatus, { label: string; dot: string } | null> = {
  off: null,
  connecting: { label: 'Waiting', dot: 'bg-warning' },
  connected: { label: 'On', dot: 'bg-success' },
  outdated: { label: 'Update', dot: 'bg-warning' },
};

export default function DocumentSidebar({ tabs, activeId, linkedIds, importing, bridgeStatus, onSelect, onRename, onClose, onCreate, onOpenFiles, onAgentBridge, onLegal, onCollapse }: Props) {
  const badge = bridgeBadge[bridgeStatus];
  return <div className="flex h-full min-h-0 flex-col overflow-y-auto">
    <div className="flex h-12 shrink-0 items-center justify-between gap-2 px-3">
      <Brand className="px-1"/>
      {onCollapse && <Tooltip label="Hide sidebar">
        <Button variant="subtle" size="icon" className="size-7" aria-label="Hide sidebar" onClick={onCollapse}><PanelLeftClose aria-hidden="true"/></Button>
      </Tooltip>}
    </div>

    <div className="grid gap-0.5 px-2 pt-1">
      <Button variant="nav" size="nav" onClick={onCreate}><Plus aria-hidden="true"/>New document</Button>
      <Button variant="nav" size="nav" onClick={onOpenFiles} disabled={importing}><Upload aria-hidden="true"/>{importing ? 'Importing…' : 'Upload files'}</Button>
    </div>

    <div className="mt-5 flex items-center justify-between px-4 pb-1 text-xs font-medium text-muted">
      <span>Documents <span className="ml-1 tabular-nums opacity-70">{tabs.length}</span></span>
    </div>
    <nav className="min-h-32 flex-1 overflow-y-auto px-2 pb-3" aria-label="Documents">
      {tabs.map(tab => {
        const selected = tab.id === activeId;
        const linked = linkedIds.has(tab.id);
        const DocIcon = linked ? HardDrive : FileText;
        return <div key={tab.id} className={cn('group relative flex items-center rounded-md transition-colors', selected ? 'bg-hover text-ink' : 'text-muted hover:bg-hover hover:text-ink')}>
          <button type="button" aria-current={selected ? 'true' : undefined} title={linked ? `${tab.name} · synced with a file on disk` : tab.name}
            className="flex h-8 min-w-0 flex-1 cursor-pointer items-center gap-2.5 rounded-md pr-7 pl-2 text-left text-[13px] outline-none focus-visible:ring-2 focus-visible:ring-ink/20"
            onClick={() => onSelect(tab.id)} onDoubleClick={() => onRename(tab.id)}>
            <DocIcon className="size-4 shrink-0 opacity-70" aria-hidden="true"/>
            <span className={cn('truncate', selected && 'font-medium')}>{tab.name}</span>
            {tab.isDirty && <i className="size-1.5 shrink-0 rounded-full bg-accent-ink" title={linked ? 'Unsaved changes' : 'Changed since source download'}/>}
          </button>
          <button type="button" aria-label={`Close ${tab.name}`} onClick={() => onClose(tab.id)}
            className="absolute right-1 grid size-6 cursor-pointer place-items-center rounded text-muted opacity-0 transition-opacity group-hover:opacity-100 hover:bg-border/60 hover:text-ink focus-visible:opacity-100 max-md:opacity-100">
            <X className="size-3.5" aria-hidden="true"/>
          </button>
        </div>;
      })}
      <button type="button" onClick={onOpenFiles} disabled={importing}
        className="mt-3 flex w-full cursor-pointer flex-col items-center gap-1 rounded-lg border border-dashed border-border px-3 py-4 text-center text-xs text-muted transition-colors hover:border-muted/60 hover:bg-hover hover:text-ink disabled:opacity-50">
        <Upload className="mb-1 size-4" aria-hidden="true"/>
        <span className="font-medium text-ink">Drop Markdown files here</span>
        <span>or anywhere in the window</span>
        <span className="mt-1 text-[11px] opacity-80">.md, .markdown, .txt · up to 2 MB each</span>
      </button>
    </nav>

    <div className="grid shrink-0 gap-0.5 border-t border-border px-2 py-2">
      <Button variant="nav" size="nav" onClick={onAgentBridge}>
        <Bot aria-hidden="true"/>Agent bridge
        {badge && <span className="ml-auto inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-1.5 py-px text-[11px] text-ink">
          <i className={cn('size-1.5 rounded-full', badge.dot)}/>{badge.label}
        </span>}
      </Button>
      <DesktopSetupLink variant="nav" size="nav"/>
      <InstallButton variant="nav" size="nav"/>
      <Button asChild variant="nav" size="nav">
        <a href="https://buymeacoffee.com/atmenterpr4" target="_blank" rel="noreferrer">
          <Coffee aria-hidden="true"/>Support the project<ArrowUpRight className="ml-auto opacity-60" aria-hidden="true"/>
        </a>
      </Button>
    </div>
    <div className="shrink-0 space-y-1.5 px-4 pt-1 pb-4 text-[11px] text-muted">
      <p className="flex items-center gap-1.5"><ShieldCheck className="size-3.5 text-success" aria-hidden="true"/>Your files stay in your browser</p>
      <nav className="flex flex-wrap items-center gap-x-3 gap-y-1" aria-label="Website information">
        <button type="button" className="cursor-pointer hover:text-ink hover:underline" onClick={() => onLegal('privacy')}>Privacy</button>
        <button type="button" className="cursor-pointer hover:text-ink hover:underline" onClick={() => onLegal('disclaimer')}>Disclaimer</button>
        <span>© {new Date().getFullYear()} <a className="hover:text-ink hover:underline" href="https://www.appsthatmatter.uk" target="_blank" rel="noreferrer">Apps That Matter</a></span>
      </nav>
    </div>
  </div>;
}
