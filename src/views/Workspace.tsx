import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { ToggleGroup } from 'radix-ui';
import {
  AArrowDown, AArrowUp, BookOpenText, Check, ChevronDown, CircleAlert, Code, Columns2, Download, Eye, FileCode, FileDown, FileText,
  FileType, FolderPlus, HardDrive, Maximize2, Menu, Minimize2, Moon, PanelLeftOpen, Plus, Save, Settings2, Share2, Sun, Text, Upload, X,
} from 'lucide-react';
import AgentBridgeDialog from '../components/AgentBridgeDialog';
import DocumentSidebar from '../components/DocumentSidebar';
import LegalDialog from '../components/LegalDialog';
import SubscribeDialog from '../components/SubscribeDialog';
import MarkdownEditor from '../components/MarkdownEditor';
import ShareDialog from '../components/ShareDialog';
import SidebarResizer from '../components/SidebarResizer';
import Button from '../components/ui/Button';
import { Dialog, SheetContent, SheetTitle } from '../components/ui/Dialog';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem,
  DropdownMenuSeparator, DropdownMenuShortcut, DropdownMenuTrigger,
} from '../components/ui/DropdownMenu';
import { Tooltip, TooltipProvider } from '../components/ui/Tooltip';
import { welcomeMarkdown } from '../content/welcome';
import { useAgentBridge } from '../hooks/useAgentBridge';
import { useInstallPrompt } from '../hooks/useInstallPrompt';
import { cn } from '../lib/cn';
import { exportDocument, exportFilename, exportFormats } from '../lib/export';
import { listenForFileLaunches } from '../lib/fileLaunch';
import { findHeading, listHeadings, normalizeHeading } from '../lib/markdownOutline';
import { createFileLink, droppedFiles, findLinkedTab, findUnlinkedCopy, pickFiles, readExternalChange, watchFile, writeLinkedFile } from '../lib/fileSync';
import { pickFolder, readDirectory, treeFromFiles } from '../lib/folderTree';
import { readStored, storageKeys, writeStored } from '../lib/storage';
import type { LucideIcon } from 'lucide-react';
import type { LegalSection } from '../components/LegalDialog';
import type { MarkdownEditorHandle } from '../components/MarkdownEditor';
import type { ExportFormat } from '../lib/export';
import type { FileLink, OpenedFile } from '../lib/fileSync';
import type { FolderFile, FolderTree } from '../lib/folderTree';
import type { SharedDocument } from '../lib/shareLink';
import type { LayoutMode, MarkdownTab, ThemeMode } from '../types';

function readSaved<T,>(key: string, fallback: T): T {
  try { const value = readStored(key); return value ? JSON.parse(value) : fallback; } catch { return fallback; }
}
function without<T>(record: Record<string, T>, key: string) {
  if (!(key in record)) return record;
  const next = { ...record };
  delete next[key];
  return next;
}
const lineAt = (text: string, offset: number) => text.slice(0, offset).split('\n').length;
const asRecord = (value: unknown): Record<string, unknown> => value && typeof value === 'object' ? value as Record<string, unknown> : {};
const isApple = /Mac|iPhone|iPad/.test(navigator.userAgent);
const saveShortcut = isApple ? '⌘S' : 'Ctrl+S';
const sidebarShortcut = isApple ? '⌘\\' : 'Ctrl+\\';
const layouts: { mode: LayoutMode; label: string; icon: LucideIcon }[] = [
  { mode: 'editor', label: 'Editor', icon: Code },
  { mode: 'split', label: 'Split', icon: Columns2 },
  { mode: 'preview', label: 'Preview', icon: Eye },
];
const themes: { mode: ThemeMode; label: string; icon: LucideIcon }[] = [
  { mode: 'light', label: 'Light', icon: Sun },
  { mode: 'dark', label: 'Dark', icon: Moon },
  { mode: 'sepia', label: 'Sepia', icon: BookOpenText },
];
const formatIcons: Record<ExportFormat, LucideIcon> = { md: FileText, txt: Text, pdf: FileDown, docx: FileType, html: FileCode };
const defaultTabs: MarkdownTab[] = [{ id: 'welcome', name: 'Welcome.md', content: welcomeMarkdown, isDirty: false }];
const maxImportBytes = 2 * 1024 * 1024;
const sidebarWidths = { min: 220, max: 480, default: 272 };

/** A folder open in the sidebar, with its view state. Lives for this visit only: its handles cannot go into localStorage. */
type OpenFolder = {
  id: string;
  tree: FolderTree;
  /** False when the user collapsed the folder's whole section. */
  open: boolean;
  /** Sub-folder paths the user expanded. */
  expanded: ReadonlySet<string>;
  /** Tabs opened from this folder, keyed by file path, so clicking the file again reuses its tab. */
  tabs: Record<string, string>;
};
const withoutTab = (folder: OpenFolder, tabId: string): OpenFolder => Object.values(folder.tabs).includes(tabId)
  ? { ...folder, tabs: Object.fromEntries(Object.entries(folder.tabs).filter(([, id]) => id !== tabId)) }
  : folder;
function toggled(set: ReadonlySet<string>, value: string) {
  const next = new Set(set);
  if (!next.delete(value)) next.add(value);
  return next;
}

/** Read a picked or dropped file into a new tab, linked to the file on disk when there is a handle. */
async function readTab({ file, handle }: OpenedFile) {
  const content = await file.text();
  const tab: MarkdownTab = { id: crypto.randomUUID(), name: file.name, content, isDirty: false };
  return { tab, link: handle && createFileLink(handle, file.lastModified, content) };
}

export default function Workspace() {
  const [tabs, setTabs] = useState<MarkdownTab[]>(() => {
    const saved = readSaved<MarkdownTab[]>(storageKeys.tabs, defaultTabs);
    return Array.isArray(saved) && saved.every(t => typeof t.id === 'string' && typeof t.name === 'string' && typeof t.content === 'string') ? saved : defaultTabs;
  });
  const [activeId, setActiveId] = useState(() => readStored(storageKeys.activeTab) || 'welcome');
  const [layout, setLayout] = useState<LayoutMode>(() => {
    const saved = readStored(storageKeys.layout);
    return saved === 'editor' || saved === 'preview' ? saved : 'split';
  });
  const [theme, setTheme] = useState<ThemeMode>(() => {
    const saved = readStored(storageKeys.theme);
    return saved === 'dark' || saved === 'sepia' ? saved : 'light';
  });
  const [fontSize, setFontSize] = useState(() => Math.max(11, Math.min(24, Number(readStored(storageKeys.fontSize)) || 14)));
  const [legalSection, setLegalSection] = useState<LegalSection | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);
  const [notice, setNotice] = useState<{ message: string; download?: { url: string; filename: string } } | null>(null);
  const [importing, setImporting] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [renaming, setRenaming] = useState('');
  const [fullScreen, setFullScreen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(() => readStored(storageKeys.sidebar) !== 'collapsed');
  const [mobileNav, setMobileNav] = useState(false);
  const [sharing, setSharing] = useState<SharedDocument | null>(null);
  const [exporting, setExporting] = useState(false);
  // Tabs opened from a local file keep a live link to it. Handles cannot be serialised, so links last for this visit only.
  const [links, setLinks] = useState<Record<string, FileLink>>({});
  /** Disk versions waiting for the user to choose, keyed by tab, when the tab also has unsaved edits. */
  const [conflicts, setConflicts] = useState<Record<string, string>>({});
  const [diskStatus, setDiskStatus] = useState<{ id: string; message: string } | null>(null);
  const [savingToDisk, setSavingToDisk] = useState(false);
  const [agentDialog, setAgentDialog] = useState(false);
  const [subscribeDialog, setSubscribeDialog] = useState(false);
  const [folders, setFolders] = useState<OpenFolder[]>([]);
  const [documentsOpen, setDocumentsOpen] = useState(true);
  const [sidebarWidth, setSidebarWidth] = useState(() => {
    const saved = Number(readStored(storageKeys.sidebarWidth));
    return saved ? Math.max(sidebarWidths.min, Math.min(sidebarWidths.max, saved)) : sidebarWidths.default;
  });
  const install = useInstallPrompt();
  const foldersRef = useRef(folders);
  const editor = useRef<MarkdownEditorHandle>(null);
  const tabsRef = useRef(tabs);
  const activeIdRef = useRef(activeId);
  const preview = useRef<HTMLElement>(null);
  const fullScreenButton = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const folderInput = useRef<HTMLInputElement>(null);
  const dragDepth = useRef(0);
  const active = tabs.find(t => t.id === activeId) || tabs[0];
  const words = active?.content.trim().split(/\s+/).filter(Boolean).length || 0;
  const activeLink = active ? links[active.id] : undefined;
  const activeLinkRef = useRef(activeLink);
  const linksRef = useRef(links);
  const diskBadge = !activeLink ? null : diskStatus?.id === active?.id ? diskStatus.message : active?.isDirty ? 'Unsaved changes' : 'Synced with disk';
  useLayoutEffect(() => {
    tabsRef.current = tabs;
    activeIdRef.current = active?.id ?? '';
    activeLinkRef.current = activeLink;
    linksRef.current = links;
    foldersRef.current = folders;
  });

  const downloadUrl = notice?.download?.url;
  useEffect(() => {
    if (downloadUrl) return () => URL.revokeObjectURL(downloadUrl);
  }, [downloadUrl]);

  useEffect(() => { setSaveFailed(!writeStored(storageKeys.tabs, JSON.stringify(tabs))); }, [tabs]);
  useEffect(() => { writeStored(storageKeys.activeTab, active?.id || ''); }, [active?.id]);
  useEffect(() => { writeStored(storageKeys.layout, layout); }, [layout]);
  useEffect(() => { writeStored(storageKeys.theme, theme); document.documentElement.dataset.theme = theme; }, [theme]);
  useEffect(() => { writeStored(storageKeys.fontSize, String(fontSize)); }, [fontSize]);
  useEffect(() => { writeStored(storageKeys.sidebar, sidebarOpen ? 'open' : 'collapsed'); }, [sidebarOpen]);
  useEffect(() => { writeStored(storageKeys.sidebarWidth, String(sidebarWidth)); }, [sidebarWidth]);
  const linkedIds = useMemo(() => new Set(Object.keys(links)), [links]);

  useEffect(() => {
    if (!fullScreen) return;
    const previousOverflow = document.body.style.overflow;
    const trigger = fullScreenButton.current;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => {
      // Menus and dialogs handle their own Escape first.
      if (event.key === 'Escape' && !event.defaultPrevented && !document.querySelector('[role=dialog], [role=menu]')) {
        setFullScreen(false);
        if (document.fullscreenElement) void document.exitFullscreen();
      }
    };
    const onFullscreenChange = () => {
      if (!document.fullscreenElement) setFullScreen(false);
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      trigger?.focus();
    };
  }, [fullScreen]);

  const toggleFullScreen = async () => {
    if (fullScreen) {
      setFullScreen(false);
      if (document.fullscreenElement) await document.exitFullscreen();
      return;
    }
    setFullScreen(true);
    try {
      // The whole page goes full screen (not just the reader) so menus and dialogs portalled to <body> still show.
      await document.documentElement.requestFullscreen?.();
    } catch {
      // The viewport-filling reader remains available when browser fullscreen is unavailable.
    }
    fullScreenButton.current?.focus();
  };

  const create = () => {
    const tab = { id: crypto.randomUUID(), name: `Untitled ${tabs.length + 1}.md`, content: '', isDirty: false };
    setTabs(prev => [...prev, tab]); setActiveId(tab.id); setRenaming(tab.id);
  };
  const close = (id: string) => {
    const next = tabs.filter(t => t.id !== id);
    setTabs(next);
    setLinks(prev => without(prev, id));
    setConflicts(prev => without(prev, id));
    setFolders(prev => prev.map(folder => withoutTab(folder, id)));
    if (active?.id === id) setActiveId(next[Math.max(0, tabs.findIndex(t => t.id === id) - 1)]?.id || '');
  };
  const rename = (id: string, name: string) => {
    if (name.trim()) setTabs(prev => prev.map(t => t.id === id ? { ...t, name: /\.(md|markdown|txt)$/i.test(name.trim()) ? name.trim() : `${name.trim()}.md` } : t));
    setRenaming('');
  };
  const importFiles = useCallback(async (selected: OpenedFile[], fromFileManager = false, unavailable = 0) => {
    setImporting(true);
    const valid = selected.filter(({ file }) => /\.(md|markdown|txt)$/i.test(file.name) && file.size <= maxImportBytes);
    // A file that already has a tab is switched to rather than opened twice. Without a handle there is no way to tell.
    const reopened: string[] = [];
    const fresh: OpenedFile[] = [];
    for (const item of valid) {
      const existing = item.handle && await findLinkedTab(linksRef.current, item.handle);
      if (existing) reopened.push(existing);
      else fresh.push(item);
    }
    const results = await Promise.allSettled(fresh.map(readTab));
    const imported: MarkdownTab[] = [];
    const linked: [string, FileLink][] = [];
    for (const result of results) {
      if (result.status !== 'fulfilled') continue;
      const { tab, link } = result.value;
      // A copy restored after a reload (or opened without a handle) is reused and linked to the file again.
      const copy = findUnlinkedCopy([...tabsRef.current, ...imported], { ...linksRef.current, ...Object.fromEntries(linked) }, tab.name, tab.content);
      const id = copy ?? tab.id;
      if (copy) reopened.push(copy);
      else imported.push(tab);
      if (link) linked.push([id, link]);
    }
    if (linked.length) setLinks(prev => ({ ...prev, ...Object.fromEntries(linked) }));
    if (imported.length) setTabs(prev => [...prev, ...imported]);
    const focus = imported[0]?.id ?? reopened[0];
    if (focus) {
      setActiveId(focus);
      if (fromFileManager) setLayout('preview');
    }
    const skipped = selected.length - imported.length - reopened.length;
    const action = fromFileManager ? 'opened' : 'imported';
    const parts = [
      imported.length || !reopened.length ? `${imported.length} ${imported.length === 1 ? 'document' : 'documents'} ${action}.` : '',
      reopened.length ? `${reopened.length === 1 ? `${tabsRef.current.find(tab => tab.id === reopened[0])?.name ?? 'This document'} is` : `${reopened.length} documents are`} already open.` : '',
      unavailable ? `${unavailable} could not be opened.` : '',
      skipped ? `${skipped} skipped. Use .md, .markdown or .txt files up to 2 MB each.` : '',
    ];
    setNotice({ message: parts.filter(Boolean).join(' ') });
    setImporting(false);
  }, []);
  useEffect(() => {
    listenForFileLaunches((files, unavailable) => importFiles(files, true, unavailable));
  }, [importFiles]);

  const openFiles = async () => {
    try {
      const picked = await pickFiles();
      if (picked === null) input.current?.click();
      else if (picked.length) await importFiles(picked);
    } catch {
      input.current?.click();
    }
  };

  const updateFolder = useCallback((id: string, change: (folder: OpenFolder) => OpenFolder) => {
    setFolders(prev => prev.map(folder => folder.id === id ? change(folder) : folder));
  }, []);
  const addFolder = useCallback((tree: FolderTree) => {
    setFolders(prev => [...prev, { id: crypto.randomUUID(), tree, open: true, expanded: new Set(), tabs: {} }]);
    setSidebarOpen(true);
    if (tree.truncated) setNotice({ message: `${tree.root.name} is very large, so only its first files are listed.` });
  }, []);
  const loadFolder = useCallback(async (handle: FileSystemDirectoryHandle) => {
    // Opening a folder that is already listed just brings its section back into view.
    for (const open of foldersRef.current) {
      if (open.tree.handle && await open.tree.handle.isSameEntry(handle).catch(() => false)) {
        updateFolder(open.id, folder => ({ ...folder, open: true }));
        setSidebarOpen(true);
        setNotice({ message: `${handle.name} is already open in the sidebar.` });
        return;
      }
    }
    setImporting(true);
    try {
      addFolder(await readDirectory(handle));
    } catch {
      setNotice({ message: `Could not read the folder ${handle.name}. Check that the browser may access it, then try again.` });
    } finally {
      setImporting(false);
    }
  }, [addFolder, updateFolder]);
  const loadFolders = useCallback(async (handles: FileSystemDirectoryHandle[]) => {
    // One at a time, so a folder dropped twice is still recognised as already open.
    for (const handle of handles) await loadFolder(handle);
  }, [loadFolder]);
  const openFolder = async () => {
    try {
      const handle = await pickFolder();
      if (handle === null) folderInput.current?.click();
      else if (handle) await loadFolder(handle);
    } catch {
      folderInput.current?.click();
    }
  };
  /** Re-read a folder to pick up files added, renamed or removed on disk. Expanded folders and open tabs are kept. */
  const refreshFolder = async (id: string) => {
    const folder = foldersRef.current.find(item => item.id === id);
    if (!folder?.tree.handle) return;
    try {
      const tree = await readDirectory(folder.tree.handle);
      updateFolder(id, current => ({ ...current, tree }));
    } catch {
      setNotice({ message: `Could not reload ${folder.tree.root.name}. It may have been moved or deleted.` });
    }
  };
  const openFolderFile = async (folderId: string, entry: FolderFile) => {
    const existing = foldersRef.current.find(folder => folder.id === folderId)?.tabs[entry.path];
    if (existing && tabs.some(tab => tab.id === existing)) {
      setActiveId(existing);
      return;
    }
    try {
      // The same file may already be open from the file picker, a drop or another open folder.
      const linkedTab = entry.handle && await findLinkedTab(linksRef.current, entry.handle);
      if (linkedTab) {
        updateFolder(folderId, folder => ({ ...folder, tabs: { ...folder.tabs, [entry.path]: linkedTab } }));
        setActiveId(linkedTab);
        return;
      }
      const file = entry.handle ? await entry.handle.getFile() : entry.file;
      if (!file) throw new Error('No file');
      if (file.size > maxImportBytes) {
        setNotice({ message: `${entry.name} is larger than 2 MB, so it cannot be opened.` });
        return;
      }
      const { tab, link } = await readTab({ file, handle: entry.handle });
      const id = findUnlinkedCopy(tabsRef.current, linksRef.current, tab.name, tab.content) ?? tab.id;
      if (link) setLinks(prev => ({ ...prev, [id]: link }));
      if (id === tab.id) setTabs(prev => [...prev, tab]);
      updateFolder(folderId, folder => ({ ...folder, tabs: { ...folder.tabs, [entry.path]: id } }));
      setActiveId(id);
    } catch {
      setNotice({ message: `Could not open ${entry.name}. It may have been moved or deleted; reload the folder and try again.` });
    }
  };

  const unlink = useCallback((id: string) => {
    setLinks(prev => without(prev, id));
    setConflicts(prev => without(prev, id));
  }, []);

  /** Put the disk version into the tab, editing the textarea in place when it is on screen, and mark it clean. */
  const applyFromDisk = useCallback((id: string, content: string) => {
    if (id === activeIdRef.current) editor.current?.replaceFromOutside(content);
    setTabs(prev => prev.map(tab => tab.id === id ? { ...tab, content, isDirty: false } : tab));
    setConflicts(prev => without(prev, id));
    setDiskStatus({ id, message: 'Synced from disk' });
  }, []);

  const handleExternalChange = useCallback((id: string, content: string) => {
    const tab = tabsRef.current.find(item => item.id === id);
    if (!tab) return;
    if (tab.content === content) {
      setTabs(prev => prev.map(item => item.id === id ? { ...item, isDirty: false } : item));
      setConflicts(prev => without(prev, id));
    } else if (tab.isDirty) {
      // Never overwrite unsaved work: hold the disk version until the user decides.
      setConflicts(prev => ({ ...prev, [id]: content }));
    } else {
      applyFromDisk(id, content);
    }
  }, [applyFromDisk]);

  // Watch only the open document's file; switching, closing or unlinking tears the watcher down.
  const activeTabId = active?.id;
  useEffect(() => {
    if (!activeLink || !activeTabId) return;
    return watchFile(activeLink, {
      onChange: content => handleExternalChange(activeTabId, content),
      onUnavailable: () => {
        unlink(activeTabId);
        const name = tabsRef.current.find(tab => tab.id === activeTabId)?.name ?? 'The file';
        setNotice({ message: `${name} can no longer be read from disk. Your copy stays here but is no longer synced.` });
      },
    });
  }, [activeLink, activeTabId, handleExternalChange, unlink]);

  useEffect(() => {
    if (!diskStatus) return;
    const timer = setTimeout(() => setDiskStatus(null), 2000);
    return () => clearTimeout(timer);
  }, [diskStatus]);

  const saveToDisk = async () => {
    if (!active || !activeLink || savingToDisk) return;
    const { id, name, content } = active;
    setSavingToDisk(true);
    try {
      // Catch an external edit that landed since the last poll instead of overwriting it.
      const external = await readExternalChange(activeLink).catch(() => null);
      if (external !== null && external !== content) {
        setConflicts(prev => ({ ...prev, [id]: external }));
        setNotice({ message: `${name} changed on disk. Choose which version to keep, then save again.` });
        return;
      }
      await writeLinkedFile(activeLink, content);
      setTabs(prev => prev.map(tab => tab.id === id && tab.content === content ? { ...tab, isDirty: false } : tab));
      setConflicts(prev => without(prev, id));
      setDiskStatus({ id, message: 'Saved to disk' });
    } catch (error) {
      const denied = error instanceof DOMException && error.name === 'NotAllowedError';
      setNotice({ message: denied ? `Allow file access to save ${name}, or download a copy instead.` : `Could not save ${name} to disk. Download a copy to keep your changes.` });
    } finally {
      setSavingToDisk(false);
    }
  };
  const saveRef = useRef(saveToDisk);
  useLayoutEffect(() => { saveRef.current = saveToDisk; });
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.altKey || event.shiftKey) return;
      if (event.key === '\\') {
        event.preventDefault();
        setSidebarOpen(open => !open);
        return;
      }
      if (event.key.toLowerCase() !== 's' || !activeLinkRef.current) return;
      event.preventDefault();
      void saveRef.current();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
  // Requests from coding agents via the local openmarkdown-mcp bridge (see lib/agentBridge.ts).
  const requireActive = () => {
    if (!active) throw new Error('No document is open in openMarkdown. Call open_in_editor to open one.');
    return active;
  };
  const bridge = useAgentBridge({
    getActiveDocument: () => {
      const tab = requireActive();
      const selection = editor.current?.getSelection() ?? { start: tab.content.length, end: tab.content.length };
      return {
        fileName: tab.name,
        isDirty: tab.isDirty,
        linkedToDisk: Boolean(links[tab.id]),
        fullMarkdown: tab.content,
        selectedText: tab.content.slice(selection.start, selection.end),
        selectionRange: { ...selection, startLine: lineAt(tab.content, selection.start), endLine: lineAt(tab.content, selection.end) },
        cursorLine: lineAt(tab.content, selection.end),
      };
    },
    updateContent: params => {
      const { mode, markdown, highlightDiff } = asRecord(params);
      if ((mode !== 'full' && mode !== 'selection') || typeof markdown !== 'string') throw new Error('updateContent needs mode "full" or "selection" and markdown text.');
      const tab = requireActive();
      const before = tab.content;
      const range = mode === 'full' ? { start: 0, end: before.length }
        : editor.current?.getSelection() ?? { start: before.length, end: before.length };
      const highlight = highlightDiff === true;
      const undoable = mode === 'full'
        ? editor.current?.replaceFromOutside(markdown, { highlight }) ?? false
        : editor.current?.replaceRange(range.start, range.end, markdown, { highlight }) ?? false;
      if (!undoable) {
        const next = mode === 'full' ? markdown : before.slice(0, range.start) + markdown + before.slice(range.end);
        setTabs(prev => prev.map(item => item.id === tab.id && item.content !== next ? { ...item, content: next, isDirty: true } : item));
      }
      setNotice({ message: `Your coding agent updated ${tab.name}.${undoable ? ` Press ${saveShortcut.startsWith('⌘') ? '⌘Z' : 'Ctrl+Z'} in the editor to undo.` : ''}` });
      return { fileName: tab.name, mode, undoable,
        replacedRange: { ...range, startLine: lineAt(before, range.start), endLine: lineAt(before, range.end) } };
    },
    scrollToHeading: params => {
      const { headingText } = asRecord(params);
      if (typeof headingText !== 'string') throw new Error('scrollToHeading needs headingText.');
      const tab = requireActive();
      const headings = listHeadings(tab.content);
      const match = findHeading(headings, headingText);
      if (!match) {
        throw new Error(headings.length
          ? `No heading matches "${headingText}" in ${tab.name}. Headings: ${headings.slice(0, 40).map(h => `${'#'.repeat(h.level)} ${h.text}`).join(' | ')}`
          : `${tab.name} has no headings.`);
      }
      const scrolled: string[] = [];
      if (layout !== 'preview' && editor.current?.revealOffset(match.heading.offset)) scrolled.push('editor');
      if (layout !== 'editor' && preview.current) {
        const target = Array.from(preview.current.querySelectorAll<HTMLElement>('h1, h2, h3, h4, h5, h6'))
          .filter(element => normalizeHeading(element.textContent ?? '') === match.normalized)[match.occurrence];
        // scrollIntoView scrolls whichever ancestor actually scrolls: the preview pane or, for long documents, the page.
        if (target) {
          target.scrollIntoView({ behavior: 'smooth', block: 'start' });
          scrolled.push('preview');
        }
      }
      return { heading: match.heading.text, level: match.heading.level, line: match.heading.line, scrolled };
    },
    openDocument: params => {
      const { title, markdown } = asRecord(params);
      if (typeof markdown !== 'string') throw new Error('openDocument needs markdown text.');
      const base = (typeof title === 'string' && title.trim() ? title.trim() : 'Agent notes').slice(0, 200);
      const name = /\.(md|markdown|txt)$/i.test(base) ? base : `${base}.md`;
      const tab: MarkdownTab = { id: crypto.randomUUID(), name, content: markdown, isDirty: false };
      setTabs(prev => [...prev, tab]);
      setActiveId(tab.id);
      setNotice({ message: `Your coding agent opened ${name}.` });
      window.focus();
      return { fileName: name, focused: document.hasFocus() };
    },
    focus: () => {
      window.focus();
      return { focused: document.hasFocus() };
    },
  });

  const download = async (exportFormat: ExportFormat) => {
    if (!active || !preview.current || exporting) return;
    const filename = exportFilename(active.name, exportFormat);
    setExporting(true);
    try {
      const blob = await exportDocument(exportFormat, active.content, preview.current, filename);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      link.hidden = true;
      document.body.append(link);
      link.click();
      link.remove();
      if (exportFormat !== 'pdf') setTimeout(() => URL.revokeObjectURL(url), 1000);
      // A download does not update the linked file, so a linked tab still differs from disk.
      if (exportFormat === 'md' && !links[active.id]) {
        setTabs(prev => prev.map(tab => tab.id === active.id && tab.content === active.content ? { ...tab, isDirty: false } : tab));
      }
      setNotice(exportFormat === 'pdf'
        ? { message: `${filename} is ready.`, download: { url, filename } }
        : { message: `${filename} downloaded.` });
    } catch {
      setNotice({ message: `Could not download ${filename}. Please try again.` });
    } finally {
      setExporting(false);
    }
  };

  // In the small-screen drawer, close it before switching documents or opening a dialog.
  const fromDrawer = <A extends unknown[]>(action: (...args: A) => void) => (...args: A) => { setMobileNav(false); action(...args); };
  const dirtyIds = new Set(tabs.filter(tab => tab.isDirty).map(tab => tab.id));
  const folderSections = (inDrawer: boolean) => folders.map(folder => {
    const opened = Object.entries(folder.tabs);
    return {
      id: folder.id, tree: folder.tree, open: folder.open, expanded: folder.expanded,
      activePath: opened.find(([, id]) => id === active?.id)?.[0],
      dirtyPaths: new Set(opened.filter(([, id]) => dirtyIds.has(id)).map(([path]) => path)),
      onToggleOpen: () => updateFolder(folder.id, current => ({ ...current, open: !current.open })),
      onToggle: (path: string) => updateFolder(folder.id, current => ({ ...current, expanded: toggled(current.expanded, path) })),
      onCollapseAll: () => updateFolder(folder.id, current => ({ ...current, expanded: new Set() })),
      onOpenFile: (entry: FolderFile) => {
        if (inDrawer) setMobileNav(false);
        void openFolderFile(folder.id, entry);
      },
      onRefresh: folder.tree.handle ? () => void refreshFolder(folder.id) : undefined,
      onClose: () => setFolders(prev => prev.filter(item => item.id !== folder.id)),
    };
  });
  const sidebarProps = {
    tabs, activeId: active?.id, linkedIds, importing, bridgeStatus: bridge.status,
    documentsOpen, onToggleDocuments: () => setDocumentsOpen(open => !open),
    onRename: setRenaming, onClose: close,
  };
  const statusLabel = diskBadge ?? (saveFailed ? 'Not saved' : 'Saved in browser');
  const statusWarns = (saveFailed && !diskBadge) || diskBadge === 'Unsaved changes';

  return <TooltipProvider delayDuration={400}>
    <div className="flex h-dvh overflow-hidden bg-bg text-ink"
      onDragEnter={e => { e.preventDefault(); if (e.dataTransfer.types.includes('Files')) { dragDepth.current++; setDragging(true); } }}
      onDragOver={e => e.preventDefault()}
      onDragLeave={e => { e.preventDefault(); if (--dragDepth.current <= 0) { dragDepth.current = 0; setDragging(false); } }}
      onDrop={e => { e.preventDefault(); dragDepth.current = 0; setDragging(false); if (e.dataTransfer.files.length) void droppedFiles(e.dataTransfer).then(({ files, folders }) => { if (folders.length) void loadFolders(folders); if (files.length || !folders.length) void importFiles(files); }); }}>
      <input ref={input} type="file" multiple accept=".md,.markdown,.txt" hidden onChange={e => { if (e.target.files?.length) void importFiles(Array.from(e.target.files, file => ({ file }))); e.target.value = ''; }}/>
      {/* Fallback for browsers without showDirectoryPicker. React has no typed prop for webkitdirectory, so set it on mount. */}
      <input ref={element => { element?.setAttribute('webkitdirectory', ''); folderInput.current = element; }} type="file" multiple hidden
        onChange={e => { const tree = treeFromFiles(Array.from(e.target.files ?? [])); if (tree) addFolder(tree); e.target.value = ''; }}/>

      <aside className={cn('relative hidden shrink-0 border-r border-border bg-sidebar md:block', (!sidebarOpen || fullScreen) && 'md:hidden')} style={{ width: sidebarWidth }} aria-label="Sidebar">
        <DocumentSidebar {...sidebarProps} onSelect={setActiveId} onCreate={create} onOpenFiles={() => void openFiles()}
          onOpenFolder={() => void openFolder()} folders={folderSections(false)} onInstall={install}
          onAgentBridge={() => setAgentDialog(true)} onLegal={setLegalSection} onSubscribe={() => setSubscribeDialog(true)} onCollapse={() => setSidebarOpen(false)}/>
        <SidebarResizer width={sidebarWidth} min={sidebarWidths.min} max={sidebarWidths.max} defaultWidth={sidebarWidths.default} onResize={setSidebarWidth}/>
      </aside>
      <Dialog open={mobileNav} onOpenChange={setMobileNav}>
        <SheetContent aria-describedby={undefined}>
          <SheetTitle className="sr-only">Documents</SheetTitle>
          <DocumentSidebar {...sidebarProps} onSelect={fromDrawer(setActiveId)} onCreate={fromDrawer(create)} onOpenFiles={fromDrawer(() => void openFiles())}
            onOpenFolder={fromDrawer(() => void openFolder())} folders={folderSections(true)} onInstall={install && fromDrawer(install)}
            onAgentBridge={fromDrawer(() => setAgentDialog(true))} onLegal={fromDrawer(setLegalSection)} onSubscribe={fromDrawer(() => setSubscribeDialog(true))}/>
        </SheetContent>
      </Dialog>

      <main className="flex min-w-0 flex-1 flex-col bg-surface" aria-label={fullScreen ? 'Full-screen document reader' : undefined}>
        <header className="flex h-12 shrink-0 items-center gap-1.5 border-b border-border px-2 sm:gap-2 sm:px-3">
          {!fullScreen && <Button variant="subtle" size="icon" className="md:hidden" aria-label="Open documents" onClick={() => setMobileNav(true)}><Menu aria-hidden="true"/></Button>}
          {!sidebarOpen && !fullScreen && <Tooltip label={`Show sidebar (${sidebarShortcut})`}>
            <Button variant="subtle" size="icon" className="max-md:hidden" aria-label="Show sidebar" onClick={() => setSidebarOpen(true)}><PanelLeftOpen aria-hidden="true"/></Button>
          </Tooltip>}
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            {active ? renaming === active.id
              ? <input aria-label="Document name" autoFocus defaultValue={active.name} onBlur={e => rename(active.id, e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') setRenaming(''); }}
                className="h-8 w-full max-w-64 min-w-0 rounded-md border border-border bg-bg px-2 text-sm font-medium outline-none focus:ring-2 focus:ring-ink/20"/>
              : <button type="button" title="Rename document" onClick={() => setRenaming(active.id)}
                className="flex h-8 min-w-0 cursor-pointer items-center gap-2 rounded-md px-2 text-sm font-medium transition-colors hover:bg-hover">
                {activeLink ? <HardDrive className="size-4 shrink-0 text-muted" aria-hidden="true"/> : <FileText className="size-4 shrink-0 text-muted" aria-hidden="true"/>}
                <span className="truncate">{active.name}</span>
              </button>
              : <span className="px-2 text-sm text-muted">No document open</span>}
            {active && <span className={cn('hidden shrink-0 items-center gap-1.5 text-xs lg:inline-flex', statusWarns ? 'text-warning' : 'text-muted')}>
              {statusWarns ? <CircleAlert className="size-3.5" aria-hidden="true"/> : <Check className="size-3.5" aria-hidden="true"/>}{statusLabel}
            </span>}
          </div>

          {active && !fullScreen && <ToggleGroup.Root type="single" value={layout} onValueChange={value => { if (value) setLayout(value as LayoutMode); }} aria-label="Editor layout"
            className="flex shrink-0 items-center rounded-lg bg-hover p-0.5">
            {layouts.map(({ mode, label, icon: LayoutIcon }) => <Tooltip key={mode} label={label}>
              <ToggleGroup.Item value={mode} aria-label={label}
                // The tooltip trigger owns data-state, so style the chosen layout from React state instead.
                className={cn('flex h-7 cursor-pointer items-center gap-1.5 rounded-md px-2 text-xs font-medium text-muted transition-colors hover:text-ink xl:px-2.5', layout === mode && 'bg-bg text-ink shadow-sm ring-1 ring-border')}>
                <LayoutIcon className="size-3.5" aria-hidden="true"/><span className="hidden xl:inline">{label}</span>
              </ToggleGroup.Item>
            </Tooltip>)}
          </ToggleGroup.Root>}

          <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
            {!fullScreen && <Tooltip label="Open folder">
              <Button variant="subtle" size="icon" className="max-sm:hidden" disabled={importing} aria-label="Open folder" onClick={() => void openFolder()}><FolderPlus aria-hidden="true"/></Button>
            </Tooltip>}
            {activeLink && <Tooltip label={`Save to disk (${saveShortcut})`}>
              <Button disabled={savingToDisk} aria-label={`Save ${active?.name} to disk`} onClick={() => void saveToDisk()} className="max-sm:size-8 max-sm:px-0">
                <Save aria-hidden="true"/><span className="max-sm:hidden">{savingToDisk ? 'Saving…' : 'Save'}</span>
              </Button>
            </Tooltip>}
            <Button disabled={!active} aria-label="Share" onClick={() => active && setSharing({ name: active.name, content: active.content })} className="max-sm:size-8 max-sm:px-0">
              <Share2 aria-hidden="true"/><span className="max-sm:hidden">Share</span>
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="primary" disabled={!active || exporting} aria-label="Download" className="max-sm:size-8 max-sm:px-0">
                  <Download aria-hidden="true"/><span className="max-sm:hidden">{exporting ? 'Exporting…' : 'Export'}</span><ChevronDown className="-ml-0.5 opacity-60 max-sm:hidden" aria-hidden="true"/>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent className="min-w-52">
                <DropdownMenuLabel>Download as</DropdownMenuLabel>
                {(Object.entries(exportFormats) as [ExportFormat, string][]).map(([format, label]) => {
                  const FormatIcon = formatIcons[format];
                  return <DropdownMenuItem key={format} onSelect={() => void download(format)}>
                    <FormatIcon aria-hidden="true"/>{label.replace(/ \(.*\)$/, '')}<DropdownMenuShortcut>.{format}</DropdownMenuShortcut>
                  </DropdownMenuItem>;
                })}
              </DropdownMenuContent>
            </DropdownMenu>
            <DropdownMenu>
              <Tooltip label="Display">
                <DropdownMenuTrigger asChild>
                  <Button variant="subtle" size="icon" aria-label="Display settings"><Settings2 aria-hidden="true"/></Button>
                </DropdownMenuTrigger>
              </Tooltip>
              <DropdownMenuContent className="min-w-56">
                <DropdownMenuLabel>Text size · {fontSize}px</DropdownMenuLabel>
                {/* Keep the menu open so the size can be stepped several times. */}
                <DropdownMenuItem disabled={fontSize <= 11} onSelect={e => { e.preventDefault(); setFontSize(s => Math.max(11, s - 1)); }}><AArrowDown aria-hidden="true"/>Decrease font size</DropdownMenuItem>
                <DropdownMenuItem disabled={fontSize >= 24} onSelect={e => { e.preventDefault(); setFontSize(s => Math.min(24, s + 1)); }}><AArrowUp aria-hidden="true"/>Increase font size</DropdownMenuItem>
                <DropdownMenuSeparator/>
                <DropdownMenuLabel>Color theme</DropdownMenuLabel>
                <DropdownMenuRadioGroup value={theme} onValueChange={value => setTheme(value as ThemeMode)}>
                  {themes.map(({ mode, label, icon: ThemeIcon }) => <DropdownMenuRadioItem key={mode} value={mode}><ThemeIcon aria-hidden="true"/>{label}</DropdownMenuRadioItem>)}
                </DropdownMenuRadioGroup>
                <DropdownMenuSeparator/>
                <DropdownMenuItem disabled={!active} onSelect={() => void toggleFullScreen()}>
                  {fullScreen ? <Minimize2 aria-hidden="true"/> : <Maximize2 aria-hidden="true"/>}{fullScreen ? 'Exit full screen' : 'Full screen'}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <Tooltip label={fullScreen ? 'Exit full screen (Esc)' : 'Full screen'}>
              <Button ref={fullScreenButton} variant="subtle" size="icon" className={cn(!fullScreen && 'max-sm:hidden')} disabled={!active}
                aria-label={fullScreen ? 'Exit full screen' : 'View document in full screen'} aria-pressed={fullScreen} onClick={() => void toggleFullScreen()}>
                {fullScreen ? <Minimize2 aria-hidden="true"/> : <Maximize2 aria-hidden="true"/>}
              </Button>
            </Tooltip>
          </div>
        </header>

        {active && conflicts[active.id] !== undefined && <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-warning/30 bg-warning/8 px-4 py-2.5 text-[13px]" role="status">
          <span className="flex min-w-0 items-center gap-2">
            <CircleAlert className="size-4 shrink-0 text-warning" aria-hidden="true"/>
            <span><strong className="font-medium">{active.name} changed on disk.</strong> <span className="text-muted">You also have unsaved edits here.</span></span>
          </span>
          <div className="flex gap-2">
            <Button onClick={() => setConflicts(prev => without(prev, active.id))}>Keep local changes</Button>
            <Button variant="primary" onClick={() => applyFromDisk(active.id, conflicts[active.id])}>Reload from disk</Button>
          </div>
        </div>}

        {active ? <div className={cn('grid min-h-0 flex-1', layout === 'split' && !fullScreen ? 'grid-rows-2 md:grid-cols-2 md:grid-rows-1' : 'grid-cols-1')}>
          <section aria-label="Markdown" className={cn('flex min-h-0 min-w-0 flex-col bg-editor', layout === 'split' && 'border-b border-border md:border-r md:border-b-0', (layout === 'preview' || fullScreen) && 'hidden')}>
            <MarkdownEditor ref={editor} key={active.id} value={active.content} fontSize={fontSize} onChange={content => setTabs(prev => prev.map(tab => tab.id === active.id && tab.content !== content ? { ...tab, content, isDirty: true } : tab))}/>
          </section>
          {/* Stays mounted (hidden) in the Editor layout: exports render from it. */}
          <section aria-label="Preview" className={cn('min-h-0 min-w-0 overflow-y-auto', layout === 'editor' && !fullScreen && 'hidden')}>
            <div className={cn('px-6 py-8 sm:px-10 md:py-12', fullScreen && 'py-14 md:py-20')}>
              <article ref={preview} className="markdown-preview" style={{ fontSize }}><ReactMarkdown remarkPlugins={[remarkGfm]}>{active.content || '*Your words will come to life here.*'}</ReactMarkdown></article>
            </div>
          </section>
        </div> : <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
          <span className="mb-2 grid size-12 place-items-center rounded-xl border border-border bg-bg text-muted shadow-sm"><FileText className="size-5" aria-hidden="true"/></span>
          <h2 className="text-xl font-semibold tracking-tight">A fresh start awaits</h2>
          <p className="max-w-sm text-sm text-muted">Create a document, upload Markdown files or open a folder. You can also drop files and folders anywhere in this window.</p>
          <div className="mt-3 flex gap-2">
            <Button onClick={() => void openFiles()}><Upload aria-hidden="true"/>Upload files</Button>
            <Button disabled={importing} onClick={() => void openFolder()}><FolderPlus aria-hidden="true"/>Open folder</Button>
            <Button variant="primary" onClick={create}><Plus aria-hidden="true"/>New document</Button>
          </div>
        </div>}

        <footer className="flex h-8 shrink-0 items-center justify-between gap-3 border-t border-border px-3 text-[11px] text-muted">
          <span role="status" className="flex min-w-0 items-center gap-1.5">
            <i className={cn('size-1.5 shrink-0 rounded-full', saveFailed && !activeLink ? 'bg-warning' : 'bg-success')}/>
            <span className="truncate">{activeLink ? diskStatus?.id === active?.id ? diskStatus.message : `Live sync with ${active?.name} on disk · ${saveShortcut} to save` : saveFailed ? 'Browser storage unavailable or full. Download your documents to keep them.' : active ? 'Saved in this browser · available next visit' : 'Ready when you are'}</span>
          </span>
          <div className="flex shrink-0 items-center gap-4 tabular-nums">
            {bridge.status === 'connected' && <button type="button" onClick={() => setAgentDialog(true)} title="Coding agents can read and edit the open document"
              className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-ink hover:underline"><i className="size-1.5 rounded-full bg-success"/>MCP Connected</button>}
            <span>{words} words</span>
            <span className="max-sm:hidden">{active?.content.length || 0} characters</span>
          </div>
        </footer>
      </main>

      {sharing && <ShareDialog document={sharing} onClose={() => setSharing(null)}/>}
      {notice && <div className="fixed right-4 bottom-12 z-50 flex max-w-[min(440px,calc(100vw-2rem))] items-center gap-3 rounded-lg border border-border bg-surface py-2.5 pr-2 pl-4 text-[13px] shadow-soft animate-toast-in max-sm:left-4" role="status">
        <span className="min-w-0 flex-1">{notice.message}</span>
        {notice.download && <Button asChild variant="primary" size="sm" className="h-7"><a href={notice.download.url} download={notice.download.filename}>Save PDF</a></Button>}
        <Button variant="subtle" size="icon" className="size-7" aria-label="Dismiss notification" onClick={() => setNotice(null)}><X aria-hidden="true"/></Button>
      </div>}
      <LegalDialog section={legalSection} onClose={() => setLegalSection(null)}/>
      <SubscribeDialog open={subscribeDialog} onClose={() => setSubscribeDialog(false)}/>
      <AgentBridgeDialog open={agentDialog} status={bridge.status} port={bridge.port} onEnable={bridge.enable} onDisable={bridge.disable} onClose={() => setAgentDialog(false)}/>
      {dragging && <div className="pointer-events-none fixed inset-3 z-[60] grid place-items-center rounded-2xl border-2 border-dashed border-accent-ink/50 bg-bg/85 backdrop-blur-sm animate-fade-in">
        <div className="text-center">
          <span className="mx-auto mb-4 grid size-14 place-items-center rounded-2xl bg-accent text-zinc-900 shadow-soft"><Upload className="size-6" aria-hidden="true"/></span>
          <h2 className="text-xl font-semibold tracking-tight">Drop to open</h2>
          <p className="mt-1 text-sm text-muted">Your Markdown files open as new documents, side by side. Drop a folder to browse it.</p>
          <p className="mt-3 text-xs text-muted">.md, .markdown, .txt · up to 2 MB per file</p>
        </div>
      </div>}
    </div>
  </TooltipProvider>;
}
