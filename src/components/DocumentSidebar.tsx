import {
  ArrowUpRight, Bot, Building2, ChevronDown, ChevronsUpDown, Coffee, Files, FolderPlus, HardDrive, House, KeyRound, LockKeyhole, Mail, Monitor, MonitorDown, PanelLeftClose,
  Plus, Scale, Settings, ShieldCheck, Upload, X,
} from 'lucide-react';
import Brand from './Brand';
import DraftProject from './DraftProject';
import FolderBrowser from './FolderBrowser';
import SidebarSection from './SidebarSection';
import { kindIcons } from './templateIcons';
import Button from './ui/Button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from './ui/DropdownMenu';
import { Tooltip } from './ui/Tooltip';
import { templateIds, templates } from '../content/templates';
import { detectKind, documentLabel } from '../lib/agentDocs';
import { cn } from '../lib/cn';
import { desktopSetupLabel, localFilesHash, supportLabel, supportUrl } from '../lib/siteRoutes';
import type { ComponentProps } from 'react';
import type { DraftProjectProps } from './DraftProject';
import type { LegalSection } from './LegalDialog';
import type { TemplateId } from '../content/templates';
import type { BridgeStatus } from '../lib/agentBridge';
import type { MarkdownTab } from '../types';

type Props = {
  /** Documents other than the files of draft projects, which have their own sections. */
  tabs: MarkdownTab[];
  activeId: string | undefined;
  linkedIds: ReadonlySet<string>;
  importing: boolean;
  bridgeStatus: BridgeStatus;
  documentsOpen: boolean;
  onToggleDocuments: () => void;
  /** One entry per open folder, in the order they were opened. */
  folders: (ComponentProps<typeof FolderBrowser> & { id: string })[];
  drafts: (DraftProjectProps & { id: string })[];
  /** True while the home screen is showing. */
  home: boolean;
  onHome: () => void;
  onSelect: (id: string) => void;
  onRename: (id: string) => void;
  onClose: (id: string) => void;
  onCreate: (template: TemplateId) => void;
  onOpenFiles: () => void;
  onOpenFolder: () => void;
  /** The connected model, if any. */
  modelName: string | undefined;
  onConnectModel: () => void;
  onAgentBridge: () => void;
  onLegal: (section: LegalSection) => void;
  onSubscribe: () => void;
  /** Present when the browser offers to install the app. */
  onInstall?: () => void;
  /** Hides the sidebar on wide screens; absent in the small-screen drawer, which closes itself. */
  onCollapse?: () => void;
};

const bridgeBadge: Record<BridgeStatus, { label: string; dot: string } | null> = {
  off: null,
  connecting: { label: 'Waiting', dot: 'bg-warning' },
  connected: { label: 'On', dot: 'bg-success' },
  outdated: { label: 'Update', dot: 'bg-warning' },
};

/**
 * Three fixed bands around one scrolling list: actions on top, then every open section (documents and
 * each folder) in a single scroll area with sticky headers, then the support button and one Settings & About menu at the bottom. Sections
 * collapse independently, so many folders still fit.
 */
export default function DocumentSidebar({
  tabs, activeId, linkedIds, importing, bridgeStatus, documentsOpen, onToggleDocuments, folders, drafts, home, onHome,
  onSelect, onRename, onClose, onCreate, onOpenFiles, onOpenFolder, modelName, onConnectModel, onAgentBridge, onLegal, onSubscribe, onInstall, onCollapse,
}: Props) {
  const badge = bridgeBadge[bridgeStatus];
  const empty = !tabs.length && !folders.length && !drafts.length;
  return <div className="flex h-full min-h-0 flex-col">
    <div className="flex h-12 shrink-0 items-center justify-between gap-2 px-3">
      <Brand className="px-1"/>
      {onCollapse && <Tooltip label="Hide sidebar">
        <Button variant="subtle" size="icon" className="size-7" aria-label="Hide sidebar" onClick={onCollapse}><PanelLeftClose aria-hidden="true"/></Button>
      </Tooltip>}
    </div>

    <div className="flex shrink-0 items-center gap-1 px-2 pb-2">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button className="min-w-0 flex-1 justify-start"><Plus aria-hidden="true"/><span className="truncate">New</span><ChevronDown className="ml-auto opacity-60" aria-hidden="true"/></Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="min-w-56">
          {templateIds.map(id => {
            const Icon = kindIcons[id];
            return <DropdownMenuItem key={id} onSelect={() => onCreate(id)}><Icon aria-hidden="true"/>{templates[id].label}</DropdownMenuItem>;
          })}
        </DropdownMenuContent>
      </DropdownMenu>
      <Tooltip label={importing ? 'Importing…' : 'Upload files'}>
        <Button size="icon" aria-label="Upload files" onClick={onOpenFiles} disabled={importing}><Upload aria-hidden="true"/></Button>
      </Tooltip>
      <Tooltip label="Open folder">
        <Button size="icon" aria-label="Open folder" onClick={onOpenFolder} disabled={importing}><FolderPlus aria-hidden="true"/></Button>
      </Tooltip>
    </div>

    <div className="shrink-0 px-2 pb-2">
      <Button variant="nav" size="nav" aria-current={home ? 'page' : undefined} className={cn(home && 'bg-hover text-ink')} onClick={onHome}><House aria-hidden="true"/>Home</Button>
    </div>

    <div className="min-h-0 flex-1 overflow-y-auto border-t border-border pt-1">
      <SidebarSection title="Open documents" icon={Files} count={tabs.length} countLabel={tabs.length === 1 ? 'document' : 'documents'}
        open={documentsOpen} onToggle={onToggleDocuments}>
        <nav aria-label="Open documents">
          {tabs.map(tab => {
            const selected = tab.id === activeId;
            const linked = linkedIds.has(tab.id);
            const kind = detectKind(tab);
            const DocIcon = kind === 'document' && linked ? HardDrive : kindIcons[kind];
            return <div key={tab.id} className={cn('group relative flex items-center rounded-md transition-colors', selected ? 'bg-hover text-ink' : 'text-muted hover:bg-hover hover:text-ink')}>
              <button type="button" aria-current={selected ? 'true' : undefined} title={linked ? `${tab.name} · synced with a file on disk` : tab.name}
                className="flex h-7 min-w-0 flex-1 cursor-pointer items-center gap-1.5 rounded-md pr-7 pl-[26px] text-left text-[13px] outline-none focus-visible:ring-2 focus-visible:ring-ink/20"
                onClick={() => onSelect(tab.id)} onDoubleClick={() => onRename(tab.id)}>
                <DocIcon className="size-4 shrink-0 opacity-70" aria-hidden="true"/>
                <span className={cn('truncate', selected && 'font-medium')}>{documentLabel(tab)}</span>
                {tab.isDirty && <i className="size-1.5 shrink-0 rounded-full bg-accent-ink" title={linked ? 'Unsaved changes' : 'Changed since source download'}/>}
              </button>
              <button type="button" aria-label={`Close ${tab.name}`} onClick={() => onClose(tab.id)}
                className="absolute right-1 grid size-6 cursor-pointer place-items-center rounded text-muted opacity-0 transition-opacity group-hover:opacity-100 hover:bg-border/60 hover:text-ink focus-visible:opacity-100 max-md:opacity-100">
                <X className="size-3.5" aria-hidden="true"/>
              </button>
            </div>;
          })}
          {!tabs.length && <p className="py-1 pl-[26px] text-xs text-muted">No documents open.</p>}
        </nav>
      </SidebarSection>

      {drafts.map(({ id, ...draft }) => <DraftProject key={id} {...draft}/>)}
      {folders.map(({ id, ...folder }) => <FolderBrowser key={id} {...folder}/>)}

      {/* The large drop target only shows while there is nothing else to look at; afterwards a one-line hint is enough. */}
      {empty ? <button type="button" onClick={onOpenFiles} disabled={importing}
        className="mx-2 mt-2 mb-3 flex w-[calc(100%-1rem)] cursor-pointer flex-col items-center gap-1 rounded-lg border border-dashed border-border px-3 py-4 text-center text-xs text-muted transition-colors hover:border-muted/60 hover:bg-hover hover:text-ink disabled:opacity-50">
        <Upload className="mb-1 size-4" aria-hidden="true"/>
        <span className="font-medium text-ink">Drop files or folders here</span>
        <span>or anywhere in the window</span>
        <span className="mt-1 text-[11px] opacity-80">.md, .markdown, .txt · up to 2 MB each</span>
      </button> : !folders.length && <button type="button" onClick={onOpenFolder} disabled={importing}
        className="mx-2 mt-1 mb-3 flex w-[calc(100%-1rem)] cursor-pointer items-center gap-2 rounded-lg border border-dashed border-border px-3 py-2.5 text-left text-xs text-muted transition-colors hover:border-muted/60 hover:bg-hover hover:text-ink disabled:opacity-50">
        <FolderPlus className="size-4 shrink-0" aria-hidden="true"/>
        <span><span className="font-medium text-ink">Open a folder</span> of skills, prompts or notes. You can open several.</span>
      </button>}
    </div>

    {/* Everything about the app rather than the documents lives behind one button, so the lists above get the room. */}
    <div className="flex shrink-0 flex-col gap-1.5 border-t border-border p-2">
      {/* Kept out of the menu and in the accent colour so it is always in view. */}
      <Button asChild variant="accent" className="w-full justify-start">
        <a href={supportUrl} target="_blank" rel="noreferrer">
          <Coffee aria-hidden="true"/>{supportLabel}<ArrowUpRight className="ml-auto opacity-70" aria-hidden="true"/>
        </a>
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="nav" size="nav" className="data-[state=open]:bg-hover data-[state=open]:text-ink">
            <Settings aria-hidden="true"/>Settings &amp; About
            <span className="ml-auto flex items-center gap-2">
              {badge && <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-1.5 py-px text-[11px] text-ink" title={`Agent bridge: ${badge.label}`}>
                <i className={cn('size-1.5 rounded-full', badge.dot)}/>Agent {badge.label.toLowerCase()}
              </span>}
              <ChevronsUpDown className="opacity-60" aria-hidden="true"/>
            </span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent side="top" align="start" sideOffset={8} className="w-[max(var(--radix-dropdown-menu-trigger-width),16rem)]">
          <DropdownMenuLabel>AI</DropdownMenuLabel>
          <DropdownMenuItem onSelect={onConnectModel}>
            <KeyRound aria-hidden="true"/><span className="shrink-0">Model and API key</span>
            <span className="ml-auto min-w-0 truncate pl-3 text-xs text-muted">{modelName ?? 'Not connected'}</span>
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={onAgentBridge}>
            <Bot aria-hidden="true"/>Agent bridge
            <span className="ml-auto inline-flex items-center gap-1.5 text-xs text-muted">
              <i className={cn('size-1.5 rounded-full', badge?.dot ?? 'bg-border')}/>{badge?.label ?? 'Off'}
            </span>
          </DropdownMenuItem>

          <DropdownMenuSeparator/>
          <DropdownMenuLabel>App</DropdownMenuLabel>
          {onInstall && <DropdownMenuItem onSelect={onInstall}><MonitorDown aria-hidden="true"/>Install app</DropdownMenuItem>}
          <DropdownMenuItem asChild><a href={'./' + localFilesHash}><Monitor aria-hidden="true"/>{desktopSetupLabel}</a></DropdownMenuItem>

          <DropdownMenuSeparator/>
          <DropdownMenuLabel>Privacy &amp; legal</DropdownMenuLabel>
          <p className="mx-2 mb-1 flex gap-2 rounded-md bg-success/8 px-2 py-1.5 text-xs text-muted">
            <ShieldCheck className="mt-px size-3.5 shrink-0 text-success" aria-hidden="true"/>
            <span><span className="font-medium text-ink">We never receive your files.</span> They stay in your browser unless you share them, connect an agent, or ask a model you connected.</span>
          </p>
          <DropdownMenuItem onSelect={() => onLegal('privacy')}><LockKeyhole aria-hidden="true"/>Privacy</DropdownMenuItem>
          <DropdownMenuItem onSelect={() => onLegal('disclaimer')}><Scale aria-hidden="true"/>Disclaimer</DropdownMenuItem>

          <DropdownMenuSeparator/>
          <DropdownMenuLabel>About</DropdownMenuLabel>
          <DropdownMenuItem asChild>
            <a href="https://www.appsthatmatter.uk" target="_blank" rel="noreferrer">
              <Building2 aria-hidden="true"/>
              <span className="flex flex-col"><span>Apps That Matter</span><span className="text-[11px] text-muted">openMarkdown © {new Date().getFullYear()}</span></span>
              <ArrowUpRight className="ml-auto" aria-hidden="true"/>
            </a>
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={onSubscribe}><Mail aria-hidden="true"/>Subscribe for updates</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  </div>;
}
