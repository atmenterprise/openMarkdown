import { ChevronRight, ChevronsDownUp, File as PlainFile, FileText, Folder, FolderOpen, HardDrive, Plus, RefreshCw, Sparkles, X } from 'lucide-react';
import SidebarSection from './SidebarSection';
import Button from './ui/Button';
import { Tooltip } from './ui/Tooltip';
import { cn } from '../lib/cn';
import type { FolderDirectory, FolderEntry, FolderFile, FolderTree } from '../lib/folderTree';

type Props = {
  tree: FolderTree;
  /** False when the whole folder section is collapsed. */
  open: boolean;
  /** Sub-folder paths that are expanded. */
  expanded: ReadonlySet<string>;
  /** Path of the file shown in the editor, if it came from this folder. */
  activePath: string | undefined;
  dirtyPaths: ReadonlySet<string>;
  onToggleOpen: () => void;
  onToggle: (path: string) => void;
  onCollapseAll: () => void;
  onOpenFile: (file: FolderFile) => void;
  /** Present when files can be created in this folder. */
  onCreate?: () => void;
  onRefresh?: () => void;
  onClose: () => void;
};

const rowClass = 'flex h-7 w-full items-center gap-1.5 rounded-md pr-2 text-left text-[13px] outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ink/20';
// Each level indents 12px; files skip the chevron's width so their icons line up with sibling folders'.
const folderIndent = (depth: number) => ({ paddingLeft: `${depth * 12 + 6}px` });
const fileIndent = (depth: number) => ({ paddingLeft: `${depth * 12 + 26}px` });

/** One open folder: a collapsible sidebar section holding its file tree. Only Markdown and text files can be opened. */
export default function FolderBrowser({ tree, open, expanded, activePath, dirtyPaths, onToggleOpen, onToggle, onCollapseAll, onOpenFile, onCreate, onRefresh, onClose }: Props) {
  const { root } = tree;

  function renderEntries(entries: FolderEntry[], depth: number) {
    return <ul role="list" className="grid gap-px">
      {entries.map(entry => <li key={entry.path}>{entry.kind === 'directory' ? renderFolder(entry, depth) : renderFile(entry, depth)}</li>)}
    </ul>;
  }

  function renderFolder(entry: FolderDirectory, depth: number) {
    const isOpen = expanded.has(entry.path);
    const skill = entry.children.some(child => child.kind === 'file' && /^skill\.md$/i.test(child.name));
    const FolderIcon = skill ? Sparkles : isOpen ? FolderOpen : Folder;
    return <>
      <button type="button" aria-expanded={isOpen} title={entry.path} onClick={() => onToggle(entry.path)} style={folderIndent(depth)}
        className={cn(rowClass, 'cursor-pointer text-muted hover:bg-hover hover:text-ink')}>
        <ChevronRight className={cn('size-3.5 shrink-0 opacity-70 transition-transform', isOpen && 'rotate-90')} aria-hidden="true"/>
        <FolderIcon className="size-4 shrink-0 opacity-70" aria-hidden="true"/>
        <span className="truncate">{entry.name}</span>{skill && <span className="sr-only"> (skill)</span>}
      </button>
      {isOpen && (entry.children.length
        ? renderEntries(entry.children, depth + 1)
        : <p className="py-1 text-xs text-muted/70 italic" style={fileIndent(depth + 1)}>Empty folder</p>)}
    </>;
  }

  function renderFile(entry: FolderFile, depth: number) {
    if (!entry.openable) {
      return <span title={`${entry.name} · only Markdown and text files can be opened`} aria-disabled="true" style={fileIndent(depth)}
        className={cn(rowClass, 'cursor-not-allowed text-muted opacity-45 select-none')}>
        <PlainFile className="size-4 shrink-0" aria-hidden="true"/>
        <span className="truncate">{entry.name}</span>
      </span>;
    }
    const selected = entry.path === activePath;
    const FileIcon = tree.handle ? HardDrive : FileText;
    return <button type="button" aria-current={selected ? 'true' : undefined} title={entry.path} onClick={() => onOpenFile(entry)} style={fileIndent(depth)}
      className={cn(rowClass, 'cursor-pointer', selected ? 'bg-hover font-medium text-ink' : 'text-ink/85 hover:bg-hover hover:text-ink')}>
      <FileIcon className="size-4 shrink-0 opacity-70" aria-hidden="true"/>
      <span className="truncate">{entry.name}</span>
      {dirtyPaths.has(entry.path) && <i className="size-1.5 shrink-0 rounded-full bg-accent-ink" title="Unsaved changes"/>}
    </button>;
  }

  const actions = <>
    {onCreate && <Tooltip label="New skill or file">
      <Button variant="subtle" size="icon-sm" aria-label={`New skill or file in ${root.name}`} onClick={onCreate}><Plus aria-hidden="true"/></Button>
    </Tooltip>}
    {onRefresh && <Tooltip label="Reload folder">
      <Button variant="subtle" size="icon-sm" aria-label={`Reload folder ${root.name}`} onClick={onRefresh}><RefreshCw aria-hidden="true"/></Button>
    </Tooltip>}
    <Tooltip label="Collapse sub-folders">
      <Button variant="subtle" size="icon-sm" aria-label={`Collapse sub-folders of ${root.name}`} disabled={!expanded.size} onClick={onCollapseAll}><ChevronsDownUp aria-hidden="true"/></Button>
    </Tooltip>
    <Tooltip label="Close folder">
      <Button variant="subtle" size="icon-sm" aria-label={`Close folder ${root.name}`} onClick={onClose}><X aria-hidden="true"/></Button>
    </Tooltip>
  </>;

  return <SidebarSection title={root.name} icon={open ? FolderOpen : Folder} count={tree.openableCount}
    countLabel={tree.openableCount === 1 ? 'document' : 'documents'} open={open} onToggle={onToggleOpen} actions={actions}>
    <nav aria-label={`Files in ${root.name}`}>
      {root.children.length ? renderEntries(root.children, 0) : <p className="px-2 py-1 text-xs text-muted">This folder is empty.</p>}
      {tree.truncated && <p className="px-2 py-1.5 text-[11px] text-muted">Showing the first files only. Open a smaller folder to see everything.</p>}
    </nav>
  </SidebarSection>;
}
