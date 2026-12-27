import { useState } from 'react';
import { Download, FolderDown, PackageOpen, Plus, Trash2, X } from 'lucide-react';
import SidebarSection from './SidebarSection';
import { kindIcons } from './templateIcons';
import Button from './ui/Button';
import { Tooltip } from './ui/Tooltip';
import { cn } from '../lib/cn';
import { detectKind } from '../lib/agentDocs';
import type { MarkdownTab } from '../types';

export type DraftProjectProps = {
  name: string;
  files: MarkdownTab[];
  activeId: string | undefined;
  onSelect: (id: string) => void;
  onAddFile: () => void;
  onDownload: () => void;
  /** Absent in browsers that cannot write to a folder. */
  onSaveToFolder?: () => void;
  onDeleteFile: (id: string) => void;
  onDelete: () => void;
};

/** A project that so far exists only in this browser, shown like an open folder. */
export default function DraftProject({ name, files, activeId, onSelect, onAddFile, onDownload, onSaveToFolder, onDeleteFile, onDelete }: DraftProjectProps) {
  const [open, setOpen] = useState(true);
  return <SidebarSection title={`${name} (draft)`} icon={PackageOpen} open={open} onToggle={() => setOpen(current => !current)} actions={<>
    <Tooltip label="Add a reference file"><Button variant="subtle" size="icon-sm" aria-label={`Add a reference file to ${name}`} onClick={onAddFile}><Plus aria-hidden="true"/></Button></Tooltip>
    <Tooltip label="Delete draft"><Button variant="subtle" size="icon-sm" aria-label={`Delete draft ${name}`} onClick={onDelete}><Trash2 aria-hidden="true"/></Button></Tooltip>
  </>}>
    <nav aria-label={`Files in draft ${name}`}>
      {files.map(file => {
        const selected = file.id === activeId;
        const Icon = kindIcons[detectKind(file)];
        const label = file.path?.split('/').slice(1).join('/') || file.name;
        return <div key={file.id} className={cn('group relative flex items-center rounded-md transition-colors', selected ? 'bg-hover text-ink' : 'text-muted hover:bg-hover hover:text-ink')}>
          <button type="button" aria-current={selected ? 'true' : undefined} title={file.path} onClick={() => onSelect(file.id)}
            className="flex h-7 min-w-0 flex-1 cursor-pointer items-center gap-1.5 rounded-md pr-7 pl-[26px] text-left text-[13px] outline-none focus-visible:ring-2 focus-visible:ring-ink/20">
            <Icon className="size-4 shrink-0 opacity-70" aria-hidden="true"/><span className={cn('truncate', selected && 'font-medium')}>{label}</span>
          </button>
          <button type="button" aria-label={`Delete ${label}`} onClick={() => onDeleteFile(file.id)}
            className="absolute right-1 grid size-6 cursor-pointer place-items-center rounded text-muted opacity-0 transition-opacity group-hover:opacity-100 hover:bg-border/60 hover:text-ink focus-visible:opacity-100 max-md:opacity-100">
            <X className="size-3.5" aria-hidden="true"/>
          </button>
        </div>;
      })}
    </nav>
    <div className="mt-1.5 flex flex-wrap gap-1.5 pl-[22px]">
      {onSaveToFolder && <Button className="h-7 px-2 text-xs" onClick={onSaveToFolder}><FolderDown aria-hidden="true"/>Save to folder</Button>}
      <Button className="h-7 px-2 text-xs" onClick={onDownload}><Download aria-hidden="true"/>Download ZIP</Button>
    </div>
  </SidebarSection>;
}
