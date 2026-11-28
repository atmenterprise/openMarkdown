import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import AgentBridgeDialog from '../components/AgentBridgeDialog';
import DesktopSetupLink from '../components/DesktopSetupLink';
import Icon from '../components/Icon';
import LegalDialog from '../components/LegalDialog';
import type { LegalSection } from '../components/LegalDialog';
import MarkdownEditor from '../components/MarkdownEditor';
import type { MarkdownEditorHandle } from '../components/MarkdownEditor';
import ShareDialog from '../components/ShareDialog';
import SiteHeader from '../components/SiteHeader';
import { welcomeMarkdown } from '../content/welcome';
import { useAgentBridge } from '../hooks/useAgentBridge';
import { exportDocument, exportFilename, exportFormats } from '../lib/export';
import type { ExportFormat } from '../lib/export';
import { listenForFileLaunches } from '../lib/fileLaunch';
import { findHeading, listHeadings, normalizeHeading } from '../lib/markdownOutline';
import { createFileLink, droppedFiles, pickFiles, readExternalChange, watchFile, writeLinkedFile } from '../lib/fileSync';
import type { FileLink, OpenedFile } from '../lib/fileSync';
import type { SharedDocument } from '../lib/shareLink';
import { readStored, storageKeys, writeStored } from '../lib/storage';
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
const saveShortcut = /Mac|iPhone|iPad/.test(navigator.userAgent) ? '⌘S' : 'Ctrl+S';
const defaultTabs: MarkdownTab[] = [{ id: 'welcome', name: 'Welcome.md', content: welcomeMarkdown, isDirty: false }];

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
  const [exportFormat, setExportFormat] = useState<ExportFormat>('md');
  const [sharing, setSharing] = useState<SharedDocument | null>(null);
  const [exporting, setExporting] = useState(false);
  // Tabs opened from a local file keep a live link to it. Handles cannot be serialised, so links last for this visit only.
  const [links, setLinks] = useState<Record<string, FileLink>>({});
  /** Disk versions waiting for the user to choose, keyed by tab, when the tab also has unsaved edits. */
  const [conflicts, setConflicts] = useState<Record<string, string>>({});
  const [diskStatus, setDiskStatus] = useState<{ id: string; message: string } | null>(null);
  const [savingToDisk, setSavingToDisk] = useState(false);
  const [agentDialog, setAgentDialog] = useState(false);
  const editor = useRef<MarkdownEditorHandle>(null);
  const tabsRef = useRef(tabs);
  const activeIdRef = useRef(activeId);
  const preview = useRef<HTMLElement>(null);
  const reader = useRef<HTMLDivElement>(null);
  const fullScreenButton = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const dragDepth = useRef(0);
  const active = tabs.find(t => t.id === activeId) || tabs[0];
  const words = active?.content.trim().split(/\s+/).filter(Boolean).length || 0;
  const activeLink = active ? links[active.id] : undefined;
  const activeLinkRef = useRef(activeLink);
  const diskBadge = !activeLink ? null : diskStatus?.id === active?.id ? diskStatus.message : active?.isDirty ? 'Unsaved changes' : 'Synced with disk';
  useLayoutEffect(() => {
    tabsRef.current = tabs;
    activeIdRef.current = active?.id ?? '';
    activeLinkRef.current = activeLink;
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

  useEffect(() => {
    if (!fullScreen) return;
    const previousOverflow = document.body.style.overflow;
    const trigger = fullScreenButton.current;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setFullScreen(false);
        if (document.fullscreenElement === reader.current) void document.exitFullscreen();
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
      if (document.fullscreenElement === reader.current) await document.exitFullscreen();
      return;
    }
    setFullScreen(true);
    try {
      await reader.current?.requestFullscreen?.();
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
    if (active?.id === id) setActiveId(next[Math.max(0, tabs.findIndex(t => t.id === id) - 1)]?.id || '');
  };
  const rename = (id: string, name: string) => {
    if (name.trim()) setTabs(prev => prev.map(t => t.id === id ? { ...t, name: /\.(md|markdown|txt)$/i.test(name.trim()) ? name.trim() : `${name.trim()}.md` } : t));
    setRenaming('');
  };
  const importFiles = useCallback(async (selected: OpenedFile[], fromFileManager = false, unavailable = 0) => {
    setImporting(true);
    const valid = selected.filter(({ file }) => /\.(md|markdown|txt)$/i.test(file.name) && file.size <= 2 * 1024 * 1024);
    const results = await Promise.allSettled(valid.map(async ({ file, handle }) => {
      const content = await file.text();
      const tab: MarkdownTab = { id: crypto.randomUUID(), name: file.name, content, isDirty: false };
      return { tab, link: handle && createFileLink(handle, file.lastModified, content) };
    }));
    const opened = results.flatMap(result => result.status === 'fulfilled' ? [result.value] : []);
    const imported = opened.map(({ tab }) => tab);
    const linked = opened.flatMap(({ tab, link }) => link ? [[tab.id, link] as const] : []);
    if (linked.length) setLinks(prev => ({ ...prev, ...Object.fromEntries(linked) }));
    if (imported.length) {
      setTabs(prev => [...prev, ...imported]);
      setActiveId(imported[0].id);
      if (fromFileManager) setLayout('preview');
    }
    const skipped = selected.length - imported.length;
    const action = fromFileManager ? 'opened' : 'imported';
    setNotice({ message: `${imported.length} ${imported.length === 1 ? 'document' : 'documents'} ${action}.${unavailable ? ` ${unavailable} could not be opened.` : ''}${skipped ? ` ${skipped} skipped. Use .md, .markdown or .txt files up to 2 MB each.` : ''}` });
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
      if (!(event.metaKey || event.ctrlKey) || event.altKey || event.shiftKey || event.key.toLowerCase() !== 's') return;
      if (!activeLinkRef.current) return;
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

  const download = async () => {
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

  return <div className="app" onDragEnter={e => { e.preventDefault(); if (e.dataTransfer.types.includes('Files')) { dragDepth.current++; setDragging(true); } }} onDragOver={e => e.preventDefault()} onDragLeave={e => { e.preventDefault(); if (--dragDepth.current <= 0) { dragDepth.current = 0; setDragging(false); } }} onDrop={e => { e.preventDefault(); dragDepth.current = 0; setDragging(false); if (e.dataTransfer.files.length) void droppedFiles(e.dataTransfer).then(files => importFiles(files)); }}>
    <input ref={input} type="file" multiple accept=".md,.markdown,.txt" hidden onChange={e => { if (e.target.files?.length) void importFiles(Array.from(e.target.files, file => ({ file }))); e.target.value = ''; }}/>
    <SiteHeader onAgentBridge={() => setAgentDialog(true)} agentBridgeOn={Boolean(bridge.port)}/>
    <div className="workspace-shell">
      <aside className="sidebar">
        <button className="button primary upload-button" onClick={() => void openFiles()} disabled={importing}><Icon name="upload"/>{importing ? 'Importing…' : 'Upload files'}<span className="button-plus">+</span></button>
        <div className="section-label">DOCUMENTS <span>{tabs.length}</span><button onClick={create} aria-label="New document"><Icon name="plus" size={16}/></button></div>
        <nav className="document-list" aria-label="Documents">{tabs.map(tab => <div key={tab.id} className={`document-row ${active?.id === tab.id ? 'selected' : ''}`}>
          <button className="document-select" onClick={() => setActiveId(tab.id)} onDoubleClick={() => setRenaming(tab.id)}><Icon name="file" size={17}/><span>{tab.name}</span>{tab.isDirty && <i title={links[tab.id] ? 'Unsaved changes' : 'Changed since source download'}/>}</button>
          <button className="close-document" aria-label={`Close ${tab.name}`} onClick={() => close(tab.id)}>×</button>
        </div>)}</nav>
        <button className="new-document" onClick={create}><Icon name="plus" size={16}/> New document</button>
        <div className="sidebar-bottom"><button className="import-card" onClick={() => void openFiles()}><span className="import-icon"><Icon name="upload" size={20}/></span><strong>Bring your ideas along</strong><span>Drop multiple Markdown files<br/>anywhere to get started.</span><small>.md, .markdown, .txt · up to 2 MB each</small></button><div className="privacy-note"><Icon name="check" size={14}/> Your files stay in your browser</div></div>
      </aside>
      <main className="main">
        <div ref={reader} className={`editor-card ${fullScreen ? 'is-fullscreen' : ''}`} role={fullScreen ? 'region' : undefined} aria-label={fullScreen ? 'Full-screen document reader' : undefined}>
          <div className="document-toolbar"><div className="current-document"><span className="file-badge"><Icon name="file"/></span>{active ? renaming === active.id ? <input aria-label="Document name" autoFocus defaultValue={active.name} onBlur={e => rename(active.id, e.target.value)} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') setRenaming(''); }}/> : <button title="Rename document" onClick={() => setRenaming(active.id)}>{active.name}<span>⌄</span></button> : <strong>No document open</strong>}<span className="saved-badge"><Icon name="check" size={13}/> {diskBadge ?? (saveFailed ? 'Not saved' : 'Saved in browser')}</span></div><div className="document-actions">
            {activeLink && <button className="button" disabled={savingToDisk} title={`Save to ${active?.name} on disk (${saveShortcut})`} onClick={() => void saveToDisk()}><Icon name="save" size={16}/> {savingToDisk ? 'Saving…' : 'Save'}</button>}
            <button className="button share-button" disabled={!active} onClick={() => active && setSharing({ name: active.name, content: active.content })}><Icon name="share" size={16}/> Share</button>
            <div className="download-controls">
              <div className="download-format">
                <select aria-label="Download format" value={exportFormat} disabled={!active || exporting} onChange={e => setExportFormat(e.target.value as ExportFormat)}>
                  {Object.entries(exportFormats).map(([format, label]) => <option key={format} value={format}>{label}</option>)}
                </select>
                <Icon name="chevron" size={13}/>
              </div>
              <button className="button download-button" disabled={!active || exporting} onClick={() => void download()}><Icon name="download" size={16}/> {exporting ? 'Exporting…' : 'Download'}</button>
            </div>
            </div>
          </div>
          <div className="view-toolbar"><div className="view-switch" aria-label="Editor layout">{(['editor', 'split', 'preview'] as LayoutMode[]).map(mode => <button key={mode} aria-pressed={layout === mode} className={layout === mode ? 'active' : ''} onClick={() => setLayout(mode)}><Icon name={mode === 'editor' ? 'code' : mode === 'split' ? 'split' : 'eye'} size={15}/>{mode[0].toUpperCase() + mode.slice(1)}</button>)}</div><div className="appearance-controls"><button ref={fullScreenButton} className="fullscreen-button" disabled={!active} aria-label={fullScreen ? 'Exit full screen' : 'View document in full screen'} aria-pressed={fullScreen} onClick={() => void toggleFullScreen()}><Icon name={fullScreen ? 'collapse' : 'expand'} size={15}/><span>{fullScreen ? 'Exit full screen' : 'Full screen'}</span></button><span className="toolbar-divider"/><button aria-label="Decrease font size" disabled={fontSize <= 11} onClick={() => setFontSize(s => s - 1)}>A−</button><span>{fontSize}px</span><button aria-label="Increase font size" disabled={fontSize >= 24} onClick={() => setFontSize(s => s + 1)}>A+</button><span className="toolbar-divider"/><select aria-label="Color theme" value={theme} onChange={e => setTheme(e.target.value as ThemeMode)}><option value="light">☼ Light</option><option value="dark">☾ Dark</option><option value="sepia">◐ Sepia</option></select></div></div>
          {active && conflicts[active.id] !== undefined && <div className="sync-banner" role="status">
            <span><strong>{active.name} changed on disk.</strong> You also have unsaved edits here.</span>
            <div>
              <button type="button" className="button primary" onClick={() => applyFromDisk(active.id, conflicts[active.id])}>Reload from disk</button>
              <button type="button" className="button" onClick={() => setConflicts(prev => without(prev, active.id))}>Keep local changes</button>
            </div>
          </div>}
          {active ? <div className={`panels layout-${layout}`}><section className="source-panel"><div className="panel-label"><span><Icon name="code" size={14}/> MARKDOWN</span></div><MarkdownEditor ref={editor} key={active.id} value={active.content} fontSize={fontSize} onChange={content => setTabs(prev => prev.map(tab => tab.id === active.id && tab.content !== content ? { ...tab, content, isDirty: true } : tab))}/></section><section className="preview-panel"><div className="panel-label"><span><Icon name="eye" size={14}/> PREVIEW</span><span className="live"><i/> Live preview</span></div><div className="preview-scroll"><article ref={preview} className="markdown-preview" style={{ fontSize }}><ReactMarkdown remarkPlugins={[remarkGfm]}>{active.content || '*Your words will come to life here.*'}</ReactMarkdown></article></div></section></div> : <div className="empty-state"><Icon name="file" size={40}/><h2>A fresh start awaits</h2><p>Create a document or upload your Markdown files.</p><button className="button primary" onClick={create}><Icon name="plus"/> New document</button></div>}
          <div className="editor-status"><span role="status"><span className="status-dot"/> {activeLink ? diskStatus?.id === active?.id ? diskStatus.message : `Live sync with ${active?.name} on disk · ${saveShortcut} to save` : saveFailed ? 'Browser storage unavailable or full. Download your documents to keep them.' : active ? 'Saved in this browser · available next visit' : 'Ready when you are'}</span><div>{bridge.status === 'connected' && <span className="mcp-status" title="Coding agents can read and edit the open document">MCP Connected</span>}<span>{words} words</span><span>{active?.content.length || 0} characters</span><span>Markdown</span><span>UTF-8</span></div></div>
          {sharing && <ShareDialog document={sharing} onClose={() => setSharing(null)}/>}
          {notice && <div className="toast" role="status">
            <span>{notice.message}</span>
            {notice.download && <a href={notice.download.url} download={notice.download.filename}>Save PDF</a>}
            <button aria-label="Dismiss notification" onClick={() => setNotice(null)}>×</button>
          </div>}
        </div>
      </main>
    </div>
    <footer className="footer"><span>© {new Date().getFullYear()} <a href="https://www.appsthatmatter.uk" target="_blank" rel="noreferrer">Apps That Matter</a></span><nav className="footer-legal" aria-label="Website information"><DesktopSetupLink/><button onClick={() => setAgentDialog(true)}>Agent bridge{bridge.port ? ' · On' : ''}</button><button onClick={() => setLegalSection('privacy')}>Privacy</button><button onClick={() => setLegalSection('disclaimer')}>Disclaimer</button></nav><span>Made with care. Open for everyone. <span>↗</span></span></footer>
    <LegalDialog section={legalSection} onClose={() => setLegalSection(null)}/>
    <AgentBridgeDialog open={agentDialog} status={bridge.status} port={bridge.port} onEnable={bridge.enable} onDisable={bridge.disable} onClose={() => setAgentDialog(false)}/>
    {dragging && <div className="drop-overlay"><div><Icon name="upload" size={42}/><h2>Make room for your ideas.</h2><p>Drop your Markdown files to open them together.</p><small>.md, .markdown, .txt · up to 2 MB per file</small></div></div>}
  </div>;
}
