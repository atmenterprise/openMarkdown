import { useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { ToggleGroup } from 'radix-ui';
import {
  AArrowDown, AArrowUp, BookOpenText, Check, ChevronDown, CircleAlert, Code, Columns2, Download, Eye, FileCode, FileDown, FileText,
  FileType, FolderPlus, HardDrive, Maximize2, Menu, Minimize2, Moon, PanelLeftOpen, PanelRight, Save, Settings2, Share2, Sun, Text, Upload, X,
} from 'lucide-react';
import AgentPanel from '../components/agent/AgentPanel';
import AgentBridgeDialog from '../components/AgentBridgeDialog';
import ConnectModelDialog from '../components/ConnectModelDialog';
import DocumentSidebar from '../components/DocumentSidebar';
import EmptyWorkspace from '../components/EmptyWorkspace';
import FrontmatterCard from '../components/FrontmatterCard';
import GuideBar from '../components/GuideBar';
import GuideDialog from '../components/GuideDialog';
import HomeScreen from '../components/HomeScreen';
import LegalDialog from '../components/LegalDialog';
import SubscribeDialog from '../components/SubscribeDialog';
import MarkdownEditor from '../components/MarkdownEditor';
import NewProjectDialog from '../components/NewProjectDialog';
import ShareDialog from '../components/ShareDialog';
import SidebarResizer from '../components/SidebarResizer';
import SkillDetails from '../components/SkillDetails';
import { kindIcons } from '../components/templateIcons';
import Button from '../components/ui/Button';
import { Dialog, DialogClose, DialogContent, SheetContent, SheetTitle } from '../components/ui/Dialog';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem,
  DropdownMenuSeparator, DropdownMenuShortcut, DropdownMenuTrigger,
} from '../components/ui/DropdownMenu';
import { Tooltip, TooltipProvider } from '../components/ui/Tooltip';
import { guideAt, guides, practiceFolder } from '../content/guides';
import { templates } from '../content/templates';
import { welcomeMarkdown } from '../content/welcome';
import { useAgentBridge } from '../hooks/useAgentBridge';
import { useFolders } from '../hooks/useFolders';
import { useInstallPrompt } from '../hooks/useInstallPrompt';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { useModelConnection } from '../hooks/useModelConnection';
import { detectKind, documentLabel, kindLabels, parentPath, resolvePath } from '../lib/agentDocs';
import { cn } from '../lib/cn';
import { exportDocument, exportFilename, exportFormats } from '../lib/export';
import { listenForFileLaunches } from '../lib/fileLaunch';
import { readFrontmatter } from '../lib/frontmatter';
import { findHeading, listHeadings, normalizeHeading } from '../lib/markdownOutline';
import { createFileLink, droppedFiles, findLinkedTab, findUnlinkedCopy, maxImportBytes, pickFiles, readExternalChange, readTab, watchFile, writeLinkedFile } from '../lib/fileSync';
import { findEntry, listFiles, pickFolder, skillsDirectory, treeFromFiles } from '../lib/folderTree';
import { createFiles, fileNameProblem, zipFiles } from '../lib/projectFiles';
import { checkDocument } from '../lib/skillChecks';
import { readSession, readStored, storageKeys, writeSession, writeStored } from '../lib/storage';
import type { LucideIcon } from 'lucide-react';
import type { AgentTab } from '../components/agent/AgentPanel';
import type { CompanionFile } from '../components/agent/TestTab';
import type { LegalSection } from '../components/LegalDialog';
import type { MarkdownEditorHandle } from '../components/MarkdownEditor';
import type { Destination } from '../components/NewProjectDialog';
import type { TemplateId } from '../content/templates';
import type { ExportFormat } from '../lib/export';
import type { FileLink, OpenedFile } from '../lib/fileSync';
import type { FolderDirectory, FolderFile } from '../lib/folderTree';
import type { TextEdit } from '../lib/frontmatter';
import type { ProjectFile } from '../lib/projectFiles';
import type { SharedDocument } from '../lib/shareLink';
import type { GuideProgress, LayoutMode, MarkdownTab, ThemeMode } from '../types';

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
const sidebarWidths = { min: 220, max: 480, default: 272 };
const panelWidths = { min: 300, max: 640, default: 360 };
/** Files worth sending with a skill besides Markdown and text. */
const readableFile = /\.(md|markdown|txt|py|sh|js|mjs|ts|json|ya?ml|toml|csv)$/i;
/** A new visit starts by asking what to build. A reload, a file opened from the desktop and a coding agent go straight to work. */
const startsAtHome = () => readSession(storageKeys.screen) !== 'workspace' && !/^#mcp=/.test(window.location.hash) && !new URLSearchParams(window.location.search).has('open-file');
const canWriteFolders = () => Boolean(window.showDirectoryPicker);
const storedWidth = (key: string, { min, max, default: fallback }: typeof sidebarWidths) => {
  const saved = Number(readStored(key));
  return saved ? Math.max(min, Math.min(max, saved)) : fallback;
};
/** Browsers use \n inside a textarea whatever the file has, so offsets are worked out on the same text. */
const toLf = (text: string) => text.replace(/\r\n?/g, '\n');
const describeError = (error: unknown) => error instanceof DOMException && error.name === 'NotAllowedError'
  ? 'Allow the browser to edit files in this folder, then try again.'
  : error instanceof Error && error.message ? error.message : 'The files could not be created.';

/** Where new files of a kind belong in an open folder, relative to it and ending in a slash. */
function newFilePrefix(root: FolderDirectory, template: TemplateId) {
  const relative = (path: string) => path === root.path ? '' : `${path.slice(root.path.length + 1)}/`;
  if (template === 'skill') return relative(skillsDirectory(root).path);
  const usual = { subagent: ['.claude/agents', 'agents'], prompt: ['prompts'], instructions: [], document: [] }[template];
  const found = usual.map(path => findEntry(root, `${root.path}/${path}`)).find(entry => entry?.kind === 'directory');
  return found ? relative(found.path) : '';
}

function toggled(set: ReadonlySet<string>, value: string) {
  const next = new Set(set);
  if (!next.delete(value)) next.add(value);
  return next;
}

export default function Workspace() {
  const [tabs, setTabs] = useState<MarkdownTab[]>(() => {
    const saved = readSaved<MarkdownTab[]>(storageKeys.tabs, []);
    return Array.isArray(saved) && saved.every(t => typeof t.id === 'string' && typeof t.name === 'string' && typeof t.content === 'string'
      && (t.path === undefined || typeof t.path === 'string') && (t.draftProject === undefined || typeof t.draftProject === 'string')) ? saved : [];
  });
  const [activeId, setActiveIdState] = useState(() => readStored(storageKeys.activeTab) || '');
  const [home, setHome] = useState(startsAtHome);
  /** Every way of opening a document leaves the home screen. */
  const setActiveId = useCallback((id: string) => { setActiveIdState(id); setHome(false); }, []);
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
  const [documentsOpen, setDocumentsOpen] = useState(true);
  const [sidebarWidth, setSidebarWidth] = useState(() => storedWidth(storageKeys.sidebarWidth, sidebarWidths));
  const [panelWidth, setPanelWidth] = useState(() => storedWidth(storageKeys.agentPanelWidth, panelWidths));
  const wide = useMediaQuery('(min-width: 1024px)');
  const [panelOpen, setPanelOpen] = useState(() => readStored(storageKeys.agentPanel) === 'open' && window.matchMedia('(min-width: 1024px)').matches);
  const [panelTab, setPanelTab] = useState<AgentTab>('check');
  const [detailsOpen, setDetailsOpen] = useState(true);
  const [creating, setCreating] = useState<{ template: TemplateId; destination: string } | null>(null);
  const [guideDialog, setGuideDialog] = useState(false);
  const [connecting, setConnecting] = useState(false);
  /** Draft files waiting for the user to confirm that they should be deleted for good. */
  const [deleting, setDeleting] = useState<{ ids: string[]; label: string } | null>(null);
  const model = useModelConnection();
  const install = useInstallPrompt();
  const editor = useRef<MarkdownEditorHandle>(null);
  const tabsRef = useRef(tabs);
  const activeIdRef = useRef(activeId);
  const preview = useRef<HTMLElement>(null);
  const fullScreenButton = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const folderInput = useRef<HTMLInputElement>(null);
  const dragDepth = useRef(0);
  const active = home ? undefined : tabs.find(t => t.id === activeId) || tabs[0];
  const words = active?.content.trim().split(/\s+/).filter(Boolean).length || 0;
  const activeLink = active ? links[active.id] : undefined;
  const activeLinkRef = useRef(activeLink);
  const linksRef = useRef(links);
  const diskBadge = !activeLink ? null : diskStatus && diskStatus.id === active?.id ? diskStatus.message : active?.isDirty ? 'Unsaved changes' : 'Synced with disk';
  useLayoutEffect(() => {
    tabsRef.current = tabs;
    activeIdRef.current = active?.id ?? '';
    activeLinkRef.current = activeLink;
    linksRef.current = links;
  });

  const downloadUrl = notice?.download?.url;
  useEffect(() => {
    if (downloadUrl) return () => URL.revokeObjectURL(downloadUrl);
  }, [downloadUrl]);

  useEffect(() => { setSaveFailed(!writeStored(storageKeys.tabs, JSON.stringify(tabs))); }, [tabs]);
  useEffect(() => { if (!home) writeStored(storageKeys.activeTab, active?.id || ''); }, [active?.id, home]);
  useEffect(() => { writeStored(storageKeys.layout, layout); }, [layout]);
  useEffect(() => { writeStored(storageKeys.theme, theme); document.documentElement.dataset.theme = theme; }, [theme]);
  useEffect(() => { writeStored(storageKeys.fontSize, String(fontSize)); }, [fontSize]);
  useEffect(() => { writeStored(storageKeys.sidebar, sidebarOpen ? 'open' : 'collapsed'); }, [sidebarOpen]);
  useEffect(() => { writeStored(storageKeys.sidebarWidth, String(sidebarWidth)); }, [sidebarWidth]);
  useEffect(() => { writeStored(storageKeys.agentPanelWidth, String(panelWidth)); }, [panelWidth]);
  useEffect(() => { if (wide) writeStored(storageKeys.agentPanel, panelOpen ? 'open' : 'closed'); }, [panelOpen, wide]);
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

  const notify = useCallback((message: string) => setNotice({ message }), []);
  /** Called whenever a folder opens, so its files are in view. */
  const showSidebar = useCallback(() => { setSidebarOpen(true); setHome(false); }, []);
  const { folders, addFolder, loadFolder, loadFolders, chooseFolder, updateFolder, refreshFolder, openFolderFile, createInFolder, forgetTab, closeFolder } = useFolders({
    tabsRef, linksRef, setTabs, setLinks, selectTab: setActiveId, notify, setBusy: setImporting, showSidebar,
  });

  const addTabs = (files: ProjectFile[], draftProject?: string, practice?: GuideProgress) => {
    const added = files.map((file, index): MarkdownTab => ({ id: crypto.randomUUID(), name: file.path.split('/').at(-1)!, content: file.content, isDirty: false,
      ...(draftProject ? { path: file.path, draftProject } : {}), ...(practice && index === 0 ? { practice } : {}) }));
    setTabs(prev => [...prev, ...added]);
    setActiveId(added[0].id);
  };
  const readGuide = () => {
    setGuideDialog(false);
    // Compare the text, not the name: a copy saved by an earlier version, or edited since, is not this guide.
    const open = tabs.find(tab => tab.content === welcomeMarkdown);
    if (open) setActiveId(open.id);
    else addTabs([{ path: 'Welcome.md', content: welcomeMarkdown }]);
  };
  /** Continue a lesson, or start it with a fresh practice document. */
  const startGuide = (guide: TemplateId) => {
    setGuideDialog(false);
    // On a phone, half the height is too little for a skill's form and its text.
    if (window.matchMedia('(max-width: 767px)').matches) setLayout('editor');
    else if (layout === 'preview') setLayout('split');
    const open = tabs.find(tab => tab.practice?.guide === guide);
    if (open) { setActiveId(open.id); return; }
    let folder = practiceFolder;
    for (let number = 2; tabs.some(tab => tab.draftProject && tab.path?.split('/')[0] === folder); number++) folder = `${practiceFolder}-${number}`;
    addTabs(guides[guide].files(folder), guide === 'skill' ? crypto.randomUUID() : undefined, { guide, step: 0 });
  };
  const setPractice = (id: string, practice: GuideProgress | undefined) => setTabs(prev => prev.map(tab => tab.id === id ? { ...tab, practice } : tab));
  const startCreating = (template: TemplateId, destination?: string) => {
    const writable = folders.filter(folder => folder.tree.handle);
    setCreating({ template, destination: destination ?? writable[0]?.id ?? 'draft' });
  };
  /** Returns what went wrong, or null once the files exist. */
  const createProject = async (files: ProjectFile[], destination: string, template: TemplateId) => {
    try {
      if (destination === 'draft') {
        const root = files[0].path.split('/')[0];
        if (template === 'skill' && tabs.some(tab => tab.draftProject && tab.path?.split('/')[0] === root)) return `You already have a draft called ${root}. Choose another name.`;
        addTabs(files, template === 'skill' ? crypto.randomUUID() : undefined);
      } else {
        const folderId = destination === 'pick' ? await chooseFolder(true) : destination;
        if (!folderId) return 'No folder was chosen.';
        await createInFolder(folderId, files);
      }
      if (layout === 'preview') setLayout('split');
      setCreating(null);
      return null;
    } catch (error) {
      return describeError(error);
    }
  };

  const closeAll = (ids: string[]) => {
    const next = tabs.filter(t => !ids.includes(t.id));
    setTabs(next);
    for (const id of ids) {
      setLinks(prev => without(prev, id));
      setConflicts(prev => without(prev, id));
      forgetTab(id);
    }
    if (active && ids.includes(active.id)) setActiveId(next[Math.max(0, tabs.findIndex(t => t.id === active.id) - 1)]?.id || next.at(-1)?.id || '');
  };
  const close = (id: string) => closeAll([id]);
  const rename = (id: string, name: string) => {
    setRenaming('');
    const tab = tabs.find(item => item.id === id);
    if (!tab || !name.trim()) return;
    const next = /\.(md|markdown|txt)$/i.test(name.trim()) ? name.trim() : `${name.trim()}.md`;
    // A draft's files become real files later, so their names must be usable and unique now.
    const path = tab.draftProject && tab.path ? `${parentPath(tab.path)}/${next}` : tab.path;
    if (tab.draftProject && next !== tab.name) {
      const problem = fileNameProblem(next) ?? (tabs.some(item => item.id !== id && item.draftProject === tab.draftProject && item.path?.toLowerCase() === path?.toLowerCase()) ? `This draft already has a file called ${next}.` : null);
      if (problem) { notify(problem); return; }
    }
    setTabs(prev => prev.map(item => item.id === id ? { ...item, name: next, ...(path ? { path } : {}) } : item));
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
    const results = await Promise.allSettled(fresh.map(item => readTab(item)));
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
  }, [setActiveId]);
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

  const openFolder = async () => {
    try {
      if (await chooseFolder() === undefined) folderInput.current?.click();
    } catch {
      folderInput.current?.click();
    }
  };

  const draftProjects = useMemo(() => {
    const projects = new Map<string, { id: string; name: string; files: MarkdownTab[] }>();
    for (const tab of tabs) {
      if (!tab.draftProject) continue;
      const project = projects.get(tab.draftProject) ?? { id: tab.draftProject, name: tab.path?.split('/')[0] || tab.name, files: [] };
      project.files.push(tab);
      projects.set(tab.draftProject, project);
    }
    return [...projects.values()];
  }, [tabs]);
  const draftFiles = (files: MarkdownTab[]) => files.map(tab => ({ path: tab.path ?? tab.name, content: tab.content }));
  const saveFile = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.hidden = true;
    document.body.append(link);
    link.click();
    link.remove();
    return url;
  };
  const downloadDraft = async (name: string, files: MarkdownTab[]) => {
    try {
      const url = saveFile(await zipFiles(draftFiles(files)), `${name}.zip`);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      notify(`${name}.zip downloaded. The draft stays here too.`);
    } catch {
      notify(`Could not download ${name}. Please try again.`);
    }
  };
  /** Write a draft into a folder; its tabs then sync with the new files like any other opened from disk. */
  const saveDraft = async (name: string, files: MarkdownTab[]) => {
    try {
      const handle = await pickFolder();
      if (!handle) return;
      const created = await createFiles(handle, draftFiles(files));
      const saved = await Promise.all(created.map(async (file, index) => ({ id: files[index].id, path: `${handle.name}/${file.path}`,
        link: createFileLink(file.handle, (await file.handle.getFile()).lastModified, file.content) })));
      setLinks(prev => ({ ...prev, ...Object.fromEntries(saved.map(item => [item.id, item.link])) }));
      setTabs(prev => prev.map(tab => {
        const item = saved.find(entry => entry.id === tab.id);
        return item ? { ...tab, path: item.path, draftProject: undefined, isDirty: tab.content !== item.link.lastKnownContent } : tab;
      }));
      const folderId = await loadFolder(handle, true);
      if (folderId) {
        // The folder may have been open already, in which case its tree does not list the new files yet.
        await refreshFolder(folderId, true);
        updateFolder(folderId, folder => ({ ...folder, tabs: { ...folder.tabs, ...Object.fromEntries(saved.map(item => [item.path, item.id])) } }));
      }
      notify(`${name} saved in ${handle.name}. Its files now sync with disk.`);
    } catch (error) {
      notify(describeError(error));
    }
  };
  const addDraftFile = (projectId: string, path: string) => addTabs([{ path, content: '' }], projectId);
  const addReference = ({ id, name, files }: (typeof draftProjects)[number]) => {
    const taken = new Set(files.map(file => file.path?.toLowerCase()));
    let number = 1;
    while (taken.has(`${name}/references/reference${number > 1 ? `-${number}` : ''}.md`.toLowerCase())) number++;
    addDraftFile(id, `${name}/references/reference${number > 1 ? `-${number}` : ''}.md`);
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
      const field = document.activeElement;
      if (field instanceof HTMLElement && field.closest('[data-commit-on-save]')) {
        // Leaving the field queues its edit; save right after that edit has landed.
        field.blur();
        setTimeout(() => void saveRef.current(), 0);
      } else void saveRef.current();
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
      const url = saveFile(blob, filename);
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

  /** With nothing open at all, the start page says more than an empty workspace would. */
  const showHome = home || (!tabs.length && !folders.length);
  useEffect(() => { writeSession(storageKeys.screen, showHome ? 'home' : 'workspace'); }, [showHome]);

  // What the open document is, and what surrounds it, for the checks and the Assist and Test tabs.
  const source = useMemo(() => toLf(active?.content ?? ''), [active?.content]);
  const front = useMemo(() => readFrontmatter(source), [source]);
  const activeFolder = active && folders.find(folder => Object.values(folder.tabs).includes(active.id));
  const activePath = (active && Object.entries(activeFolder?.tabs ?? {}).find(([, id]) => id === active.id)?.[0]) ?? active?.path;
  const kind = active ? detectKind({ name: active.name, path: activePath, content: source }) : 'document';
  const draftTabs = active?.draftProject ? tabs.filter(tab => tab.draftProject === active.draftProject) : null;
  const directory = activePath ? parentPath(activePath) : '';
  // Checking reads the whole text, so let it lag behind fast typing.
  const checkedSource = useDeferredValue(source);
  const checks = !active ? [] : checkDocument(checkedSource, {
    kind, folderName: directory.split('/').at(-1) || undefined,
    fileExists: path => {
      const target = resolvePath(directory, path);
      if (!target || !directory) return undefined;
      if (draftTabs) return /\.(md|markdown|txt)$/i.test(path) ? draftTabs.some(tab => tab.path === target) : undefined;
      if (!activeFolder) return undefined;
      return Boolean(findEntry(activeFolder.tree.root, target)) || (activeFolder.tree.truncated ? undefined : false);
    },
    readFile: path => {
      const target = resolvePath(directory, path);
      return tabs.find(tab => tab.path === target && target !== null && tab.draftProject === active.draftProject)?.content;
    },
  });
  const companions: CompanionFile[] = kind !== 'skill' || !directory ? [] : draftTabs
    ? draftTabs.filter(tab => tab.id !== active?.id).map(tab => ({ path: tab.path!.slice(directory.length + 1), read: async () => tab.content }))
    : (() => {
      const folder = activeFolder && findEntry(activeFolder.tree.root, directory);
      if (!activeFolder || folder?.kind !== 'directory') return [];
      return listFiles(folder).filter(file => file.path !== activePath && readableFile.test(file.name)).slice(0, 50).map(file => ({
        path: file.path.slice(directory.length + 1),
        read: async () => {
          // Unsaved edits in an open tab are what the user means to test.
          const open = tabsRef.current.find(tab => tab.id === activeFolder.tabs[file.path]);
          if (open) return open.content;
          const data = await (file.handle ? file.handle.getFile() : file.file);
          if (!data || data.size > maxImportBytes) throw new Error('Unreadable');
          return data.text();
        },
      }));
    })();

  /** The small-screen panel is modal and holds focus, so it must be gone before the editor can be used. */
  const besidePanel = (action: () => void) => {
    if (wide || !panelOpen) action();
    else {
      setPanelOpen(false);
      setTimeout(action, 80);
    }
  };
  const editActive = (edit: TextEdit, highlight = false) => besidePanel(() => {
    const id = active?.id;
    const next = source.slice(0, edit.start) + edit.text + source.slice(edit.end);
    // The edit belongs to the document it was made for, even if the user has just switched to another one.
    if (id === activeIdRef.current && editor.current?.replaceFromOutside(next, { highlight })) return;
    setTabs(prev => prev.map(tab => tab.id === id && tab.content !== next ? { ...tab, content: next, isDirty: true } : tab));
  });
  const reveal = (offset: number) => besidePanel(() => {
    if (editor.current?.revealOffset(offset, { focus: true })) return;
    setLayout('split');
    setTimeout(() => editor.current?.revealOffset(offset, { focus: true }), 0);
  });
  const getEditorSelection = useCallback(() => editor.current?.getSelection() ?? null, []);
  const createMissing = !directory || !(draftTabs || activeFolder?.tree.handle) ? undefined : (path: string) => {
    const target = resolvePath(directory, path);
    if (!target || !active) return;
    if (!wide) setPanelOpen(false);
    if (active.draftProject) addDraftFile(active.draftProject, target);
    else if (activeFolder) void createInFolder(activeFolder.id, [{ path: target.slice(activeFolder.tree.root.path.length + 1), content: '' }]).catch(error => notify(describeError(error)));
  };
  const agentPanel = active && <AgentPanel key={active.id} tab={panelTab} onTab={setPanelTab} onClose={() => setPanelOpen(false)}
    kind={kind} name={documentLabel({ name: active.name, path: activePath })} source={source} checks={checks} connection={model.connection} files={companions}
    getSelection={getEditorSelection} onConnect={() => setConnecting(true)} onReveal={reveal} onCreateFile={createMissing}
    onEdit={edit => { if (checkedSource === source) editActive(edit); }} onApply={edit => editActive(edit, true)}/>;
  // The lesson stays in view while the user looks at another file of the practice skill.
  const practiceTab = active && (active.practice ? active : draftTabs?.find(tab => tab.practice));
  const lesson = guideAt(practiceTab?.practice);
  const practice = practiceTab?.practice;
  const lessonAnchor = lesson?.step.anchor ? source.indexOf(lesson.step.anchor) : -1;
  const guideBar = practiceTab && practice && lesson && !fullScreen && <GuideBar label={practice.guide === 'document' ? 'Editor' : templates[practice.guide].label}
    step={lesson.step} index={lesson.index} total={lesson.guide.steps.length} done={lesson.step.done?.({ source: checkedSource, checks }) ?? false}
    onReturn={practiceTab.id === active.id ? undefined : () => setActiveId(practiceTab.id)}
    onStep={step => setPractice(practiceTab.id, { ...practice, step })} onTool={tool => { setPanelTab(tool); setPanelOpen(true); }}
    onShow={lessonAnchor < 0 ? undefined : () => reveal(lessonAnchor)}
    onExample={() => { const text = lesson.step.example?.(source, directory.split('/').at(-1) ?? ''); if (text !== undefined) editActive({ start: 0, end: source.length, text }, true); }}
    onCreate={() => startCreating(practice.guide)} onExit={() => setPractice(practiceTab.id, undefined)}/>;
  const destinations: Destination[] = [
    ...folders.filter(folder => folder.tree.handle).map(folder => ({ id: folder.id, label: `Folder: ${folder.tree.root.name}`, prefix: (template: TemplateId) => newFilePrefix(folder.tree.root, template) })),
    ...(canWriteFolders() ? [{ id: 'pick', label: 'Choose a folder…', prefix: () => '' }] : []),
    { id: 'draft', label: 'This browser, as a draft', prefix: () => '' },
  ];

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
      onCreate: folder.tree.handle ? () => {
        if (inDrawer) setMobileNav(false);
        startCreating('skill', folder.id);
      } : undefined,
      onRefresh: folder.tree.handle ? () => void refreshFolder(folder.id) : undefined,
      onClose: () => closeFolder(folder.id),
    };
  });
  const draftSections = (inDrawer: boolean) => draftProjects.map(project => {
    const leave = () => { if (inDrawer) setMobileNav(false); };
    return {
      id: project.id, name: project.name, files: project.files, activeId: active?.id,
      onSelect: (id: string) => { leave(); setActiveId(id); },
      onAddFile: () => { leave(); addReference(project); },
      onDownload: () => void downloadDraft(project.name, project.files),
      onSaveToFolder: canWriteFolders() ? () => { leave(); void saveDraft(project.name, project.files); } : undefined,
      onDeleteFile: (id: string) => { leave(); setDeleting({ ids: [id], label: project.files.find(file => file.id === id)?.path ?? 'this file' }); },
      onDelete: () => { leave(); setDeleting({ ids: project.files.map(file => file.id), label: project.name }); },
    };
  });
  const sidebarProps = {
    tabs: tabs.filter(tab => !tab.draftProject), modelName: model.connection?.model, activeId: active?.id, linkedIds, importing, bridgeStatus: bridge.status,
    documentsOpen, onToggleDocuments: () => setDocumentsOpen(open => !open),
    onRename: setRenaming, onClose: close,
  };
  const KindIcon = kindIcons[kind];
  const statusLabel = diskBadge ?? (saveFailed ? 'Not saved' : 'Saved in browser');
  const statusWarns = (saveFailed && !diskBadge) || diskBadge === 'Unsaved changes';

  const themeItems = <DropdownMenuRadioGroup value={theme} onValueChange={value => setTheme(value as ThemeMode)}>
    {themes.map(({ mode, label, icon: ThemeIcon }) => <DropdownMenuRadioItem key={mode} value={mode}><ThemeIcon aria-hidden="true"/>{label}</DropdownMenuRadioItem>)}
  </DropdownMenuRadioGroup>;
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

      {showHome ? <HomeScreen recent={[...tabs].reverse().sort((a, b) => Number(b.id === activeId) - Number(a.id === activeId))} importing={importing} modelName={model.connection?.model} themeItems={themeItems}
        onCreate={template => startCreating(template)} onOpenFiles={() => void openFiles()} onOpenFolder={() => void openFolder()} onOpenGuide={() => setGuideDialog(true)} onSelect={setActiveId}
        onOpenWorkspace={tabs.length || folders.length ? () => setHome(false) : undefined} onConnectModel={() => setConnecting(true)} onLegal={setLegalSection}/> : <>
      <aside className={cn('relative hidden shrink-0 border-r border-border bg-sidebar md:block', (!sidebarOpen || fullScreen) && 'md:hidden')} style={{ width: sidebarWidth }} aria-label="Sidebar">
        <DocumentSidebar {...sidebarProps} onSelect={setActiveId} onHome={() => setHome(true)} onCreate={template => startCreating(template)} onConnectModel={() => setConnecting(true)} drafts={draftSections(false)} onOpenFiles={() => void openFiles()}
          onOpenFolder={() => void openFolder()} folders={folderSections(false)} onInstall={install}
          onGuide={() => setGuideDialog(true)} onAgentBridge={() => setAgentDialog(true)} onLegal={setLegalSection} onSubscribe={() => setSubscribeDialog(true)} onCollapse={() => setSidebarOpen(false)}/>
        <SidebarResizer width={sidebarWidth} min={sidebarWidths.min} max={sidebarWidths.max} defaultWidth={sidebarWidths.default} onResize={setSidebarWidth}/>
      </aside>
      <Dialog open={mobileNav} onOpenChange={setMobileNav}>
        <SheetContent aria-describedby={undefined}>
          <SheetTitle className="sr-only">Documents</SheetTitle>
          <DocumentSidebar {...sidebarProps} onSelect={fromDrawer(setActiveId)} onHome={fromDrawer(() => setHome(true))} onCreate={fromDrawer((template: TemplateId) => startCreating(template))}
            onConnectModel={fromDrawer(() => setConnecting(true))} drafts={draftSections(true)} onOpenFiles={fromDrawer(() => void openFiles())}
            onOpenFolder={fromDrawer(() => void openFolder())} folders={folderSections(true)} onInstall={install && fromDrawer(install)}
            onGuide={fromDrawer(() => setGuideDialog(true))} onAgentBridge={fromDrawer(() => setAgentDialog(true))} onLegal={fromDrawer(setLegalSection)} onSubscribe={fromDrawer(() => setSubscribeDialog(true))}/>
        </SheetContent>
      </Dialog>

      <main className="flex min-w-0 flex-1 flex-col bg-surface" aria-label={fullScreen ? 'Full-screen document reader' : undefined}>
        <header className="@container flex h-12 shrink-0 items-center gap-1.5 border-b border-border px-2 sm:gap-2 sm:px-3">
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
                <span className="truncate">{documentLabel({ name: active.name, path: activePath })}</span>
              </button>
              : <span className="px-2 text-sm text-muted">No document open</span>}
            {active && kind !== 'document' && <span className="hidden shrink-0 items-center gap-1.5 rounded-full border border-border px-2 py-0.5 text-xs text-muted @6xl:inline-flex"><KindIcon className="size-3.5" aria-hidden="true"/>{kindLabels[kind]}</span>}
            {active && <span className={cn('hidden shrink-0 items-center gap-1.5 text-xs @6xl:inline-flex', statusWarns ? 'text-warning' : 'text-muted')}>
              {statusWarns ? <CircleAlert className="size-3.5" aria-hidden="true"/> : <Check className="size-3.5" aria-hidden="true"/>}{statusLabel}
            </span>}
          </div>

          {active && !fullScreen && <ToggleGroup.Root type="single" value={layout} onValueChange={value => { if (value) setLayout(value as LayoutMode); }} aria-label="Editor layout"
            className="flex shrink-0 items-center rounded-lg bg-hover p-0.5">
            {layouts.map(({ mode, label, icon: LayoutIcon }) => <Tooltip key={mode} label={label}>
              <ToggleGroup.Item value={mode} aria-label={label}
                // The tooltip trigger owns data-state, so style the chosen layout from React state instead.
                className={cn('flex h-7 cursor-pointer items-center gap-1.5 rounded-md px-2 text-xs font-medium text-muted transition-colors hover:text-ink @5xl:px-2.5', layout === mode && 'bg-bg text-ink shadow-sm ring-1 ring-border')}>
                <LayoutIcon className="size-3.5" aria-hidden="true"/><span className="hidden @5xl:inline">{label}</span>
              </ToggleGroup.Item>
            </Tooltip>)}
          </ToggleGroup.Root>}

          <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
            {!fullScreen && <Tooltip label="Open folder">
              <Button variant="subtle" size="icon" className="@max-2xl:hidden" disabled={importing} aria-label="Open folder" onClick={() => void openFolder()}><FolderPlus aria-hidden="true"/></Button>
            </Tooltip>}
            {activeLink && <Tooltip label={`Save to disk (${saveShortcut})`}>
              <Button disabled={savingToDisk} aria-label={`Save ${active?.name} to disk`} onClick={() => void saveToDisk()} className="@max-2xl:size-8 @max-2xl:px-0">
                <Save aria-hidden="true"/><span className="@max-2xl:hidden">{savingToDisk ? 'Saving…' : 'Save'}</span>
              </Button>
            </Tooltip>}
            <Button disabled={!active} aria-label="Share" onClick={() => active && setSharing({ name: active.name, content: active.content })} className="@max-2xl:size-8 @max-2xl:px-0">
              <Share2 aria-hidden="true"/><span className="@max-2xl:hidden">Share</span>
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="primary" disabled={!active || exporting} aria-label="Download" className="@max-2xl:size-8 @max-2xl:px-0">
                  <Download aria-hidden="true"/><span className="@max-2xl:hidden">{exporting ? 'Exporting…' : 'Export'}</span><ChevronDown className="-ml-0.5 opacity-60 @max-2xl:hidden" aria-hidden="true"/>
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
                {themeItems}
                <DropdownMenuSeparator/>
                <DropdownMenuItem disabled={!active} onSelect={() => void toggleFullScreen()}>
                  {fullScreen ? <Minimize2 aria-hidden="true"/> : <Maximize2 aria-hidden="true"/>}{fullScreen ? 'Exit full screen' : 'Full screen'}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            {active && !fullScreen && <Tooltip label={panelOpen ? 'Hide agent tools' : 'Check, assist and test'}>
              <Button aria-pressed={panelOpen} aria-label={`Agent tools${checks.length ? `, ${checks.length} to look at` : ''}`} className={cn('@max-2xl:size-8 @max-2xl:px-0', panelOpen && 'bg-hover')} onClick={() => setPanelOpen(open => !open)}>
                <PanelRight aria-hidden="true"/><span className="@max-2xl:hidden">Agent</span>
                {checks.length > 0 && <span className={cn('rounded-full px-1.5 text-[11px] tabular-nums @max-2xl:hidden', checks[0].severity === 'error' ? 'bg-red-500/15' : 'bg-warning/15')}>{checks.length}</span>}
              </Button>
            </Tooltip>}
            <Tooltip label={fullScreen ? 'Exit full screen (Esc)' : 'Full screen'}>
              <Button ref={fullScreenButton} variant="subtle" size="icon" className={cn(!fullScreen && '@max-2xl:hidden')} disabled={!active}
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

        {guideBar}

        {active ? <div className={cn('grid min-h-0 flex-1', layout === 'split' && !fullScreen ? 'grid-rows-2 md:grid-cols-2 md:grid-rows-1' : 'grid-cols-1')}>
          <section aria-label="Markdown" className={cn('flex min-h-0 min-w-0 flex-col overflow-hidden bg-editor', layout === 'split' && 'border-b border-border md:border-r md:border-b-0', (layout === 'preview' || fullScreen) && 'hidden')}>
            {(kind === 'skill' || kind === 'subagent') && <SkillDetails key={`details-${active.id}`} kind={kind} source={source} open={detailsOpen} onToggle={() => setDetailsOpen(open => !open)} onEdit={editActive} onReveal={reveal}/>}
            <MarkdownEditor ref={editor} key={active.id} value={active.content} fontSize={fontSize} onChange={content => setTabs(prev => prev.map(tab => tab.id === active.id && tab.content !== content ? { ...tab, content, isDirty: true } : tab))}/>
          </section>
          {/* Stays mounted (hidden) in the Editor layout: exports render from it. */}
          <section aria-label="Preview" className={cn('min-h-0 min-w-0 overflow-y-auto', layout === 'editor' && !fullScreen && 'hidden')}>
            <div className={cn('px-6 py-8 sm:px-10 md:py-12', fullScreen && 'py-14 md:py-20')}>
              {front && <FrontmatterCard frontmatter={front}/>}
              <article ref={preview} className="markdown-preview" style={{ fontSize }}><ReactMarkdown remarkPlugins={[remarkGfm]}>{(front ? source.slice(front.bodyStart) : active.content).trim() ? front ? source.slice(front.bodyStart) : active.content : '*Your words will come to life here.*'}</ReactMarkdown></article>
            </div>
          </section>
        </div> : <EmptyWorkspace onStart={() => startCreating('skill')} onBrowse={() => setMobileNav(true)}/>}

        <footer className="flex h-8 shrink-0 items-center justify-between gap-3 border-t border-border px-3 text-[11px] text-muted">
          <span role="status" className="flex min-w-0 items-center gap-1.5">
            <i className={cn('size-1.5 shrink-0 rounded-full', saveFailed && !activeLink ? 'bg-warning' : 'bg-success')}/>
            <span className="truncate">{activeLink ? diskStatus && diskStatus.id === active?.id ? diskStatus.message : `Live sync with ${active?.name} on disk · ${saveShortcut} to save` : saveFailed ? 'Browser storage unavailable or full. Download your documents to keep them.' : active ? 'Saved in this browser · available next visit' : 'Ready when you are'}</span>
          </span>
          <div className="flex shrink-0 items-center gap-4 tabular-nums">
            {bridge.status === 'connected' && <button type="button" onClick={() => setAgentDialog(true)} title="Coding agents can read and edit the open document"
              className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-ink hover:underline"><i className="size-1.5 rounded-full bg-success"/>MCP Connected</button>}
            <span>{words} words</span>
            <span className="max-sm:hidden">{active?.content.length || 0} characters</span>
          </div>
        </footer>
      </main>

      {agentPanel && panelOpen && !fullScreen && (wide
        ? <aside className="relative shrink-0 border-l border-border bg-sidebar" style={{ width: panelWidth }} aria-label="Agent tools">
          <SidebarResizer side="left" label="Resize agent tools" width={panelWidth} min={panelWidths.min} max={panelWidths.max} defaultWidth={panelWidths.default} onResize={setPanelWidth}/>
          {agentPanel}
        </aside>
        : <Dialog open onOpenChange={setPanelOpen}>
          <SheetContent side="right" className="w-[min(420px,94vw)]" aria-describedby={undefined}><SheetTitle className="sr-only">Agent tools</SheetTitle>{agentPanel}</SheetContent>
        </Dialog>)}
      </>}

      {creating && <NewProjectDialog template={creating.template} destinations={destinations} initialDestination={creating.destination} onCreate={createProject} onClose={() => setCreating(null)}/>}
      <GuideDialog open={guideDialog} started={new Set(tabs.flatMap(tab => tab.practice ? [tab.practice.guide] : []))} onStart={startGuide} onRead={readGuide} onClose={() => setGuideDialog(false)}/>
      {connecting && <ConnectModelDialog connection={model.connection} choice={model.choice} onConnect={model.connect} onDisconnect={model.disconnect} onClose={() => setConnecting(false)}/>}
      <Dialog open={deleting !== null} onOpenChange={open => { if (!open) setDeleting(null); }}>
        <DialogContent title="Delete draft?" footer={<>
          <DialogClose asChild><Button>Keep it</Button></DialogClose>
          <Button variant="primary" onClick={() => { if (deleting) closeAll(deleting.ids); setDeleting(null); }}>Delete</Button>
        </>}>{deleting?.label} exists only in this browser. Deleting it cannot be undone.</DialogContent>
      </Dialog>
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
          <p className="mt-1 text-sm text-muted">Files open as documents. Drop a folder to browse its skills and prompts.</p>
          <p className="mt-3 text-xs text-muted">.md, .markdown, .txt · up to 2 MB per file</p>
        </div>
      </div>}
    </div>
  </TooltipProvider>;
}
