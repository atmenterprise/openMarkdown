import { useCallback, useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import DesktopSetupLink from '../components/DesktopSetupLink';
import Icon from '../components/Icon';
import LegalDialog from '../components/LegalDialog';
import type { LegalSection } from '../components/LegalDialog';
import MarkdownEditor from '../components/MarkdownEditor';
import ShareDialog from '../components/ShareDialog';
import SiteHeader from '../components/SiteHeader';
import { welcomeMarkdown } from '../content/welcome';
import { exportDocument, exportFilename, exportFormats } from '../lib/export';
import type { ExportFormat } from '../lib/export';
import { listenForFileLaunches } from '../lib/fileLaunch';
import type { SharedDocument } from '../lib/shareLink';
import { readStored, storageKeys, writeStored } from '../lib/storage';
import type { LayoutMode, MarkdownTab, ThemeMode } from '../types';

function readSaved<T,>(key: string, fallback: T): T {
  try { const value = readStored(key); return value ? JSON.parse(value) : fallback; } catch { return fallback; }
}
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
  const preview = useRef<HTMLElement>(null);
  const reader = useRef<HTMLDivElement>(null);
  const fullScreenButton = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const dragDepth = useRef(0);
  const active = tabs.find(t => t.id === activeId) || tabs[0];
  const words = active?.content.trim().split(/\s+/).filter(Boolean).length || 0;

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
    if (active?.id === id) setActiveId(next[Math.max(0, tabs.findIndex(t => t.id === id) - 1)]?.id || '');
  };
  const rename = (id: string, name: string) => {
    if (name.trim()) setTabs(prev => prev.map(t => t.id === id ? { ...t, name: /\.(md|markdown|txt)$/i.test(name.trim()) ? name.trim() : `${name.trim()}.md` } : t));
    setRenaming('');
  };
  const importFiles = useCallback(async (files: FileList | File[], fromFileManager = false, unavailable = 0) => {
    setImporting(true);
    const selected = Array.from(files);
    const valid = selected.filter(f => /\.(md|markdown|txt)$/i.test(f.name) && f.size <= 2 * 1024 * 1024);
    const results = await Promise.allSettled(valid.map(async file => ({ id: crypto.randomUUID(), name: file.name, content: await file.text(), isDirty: false })));
    const imported = results.flatMap(result => result.status === 'fulfilled' ? [result.value] : []);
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
      if (exportFormat === 'md') {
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

  return <div className="app" onDragEnter={e => { e.preventDefault(); if (e.dataTransfer.types.includes('Files')) { dragDepth.current++; setDragging(true); } }} onDragOver={e => e.preventDefault()} onDragLeave={e => { e.preventDefault(); if (--dragDepth.current <= 0) { dragDepth.current = 0; setDragging(false); } }} onDrop={e => { e.preventDefault(); dragDepth.current = 0; setDragging(false); if (e.dataTransfer.files.length) void importFiles(e.dataTransfer.files); }}>
    <input ref={input} type="file" multiple accept=".md,.markdown,.txt" hidden onChange={e => { if (e.target.files?.length) void importFiles(e.target.files); e.target.value = ''; }}/>
    <SiteHeader/>
    <div className="workspace-shell">
      <aside className="sidebar">
        <button className="button primary upload-button" onClick={() => input.current?.click()} disabled={importing}><Icon name="upload"/>{importing ? 'Importing…' : 'Upload files'}<span className="button-plus">+</span></button>
        <div className="section-label">DOCUMENTS <span>{tabs.length}</span><button onClick={create} aria-label="New document"><Icon name="plus" size={16}/></button></div>
        <nav className="document-list" aria-label="Documents">{tabs.map(tab => <div key={tab.id} className={`document-row ${active?.id === tab.id ? 'selected' : ''}`}>
          <button className="document-select" onClick={() => setActiveId(tab.id)} onDoubleClick={() => setRenaming(tab.id)}><Icon name="file" size={17}/><span>{tab.name}</span>{tab.isDirty && <i title="Changed since source download"/>}</button>
          <button className="close-document" aria-label={`Close ${tab.name}`} onClick={() => close(tab.id)}>×</button>
        </div>)}</nav>
        <button className="new-document" onClick={create}><Icon name="plus" size={16}/> New document</button>
        <div className="sidebar-bottom"><button className="import-card" onClick={() => input.current?.click()}><span className="import-icon"><Icon name="upload" size={20}/></span><strong>Bring your ideas along</strong><span>Drop multiple Markdown files<br/>anywhere to get started.</span><small>.md, .markdown, .txt · up to 2 MB each</small></button><div className="privacy-note"><Icon name="check" size={14}/> Your files stay in your browser</div></div>
      </aside>
      <main className="main">
        <div ref={reader} className={`editor-card ${fullScreen ? 'is-fullscreen' : ''}`} role={fullScreen ? 'region' : undefined} aria-label={fullScreen ? 'Full-screen document reader' : undefined}>
          <div className="document-toolbar"><div className="current-document"><span className="file-badge"><Icon name="file"/></span>{active ? renaming === active.id ? <input aria-label="Document name" autoFocus defaultValue={active.name} onBlur={e => rename(active.id, e.target.value)} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') setRenaming(''); }}/> : <button title="Rename document" onClick={() => setRenaming(active.id)}>{active.name}<span>⌄</span></button> : <strong>No document open</strong>}<span className="saved-badge"><Icon name="check" size={13}/> {saveFailed ? 'Not saved' : 'Saved in browser'}</span></div><div className="document-actions">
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
          {active ? <div className={`panels layout-${layout}`}><section className="source-panel"><div className="panel-label"><span><Icon name="code" size={14}/> MARKDOWN</span></div><MarkdownEditor key={active.id} value={active.content} fontSize={fontSize} onChange={content => setTabs(prev => prev.map(tab => tab.id === active.id && tab.content !== content ? { ...tab, content, isDirty: true } : tab))}/></section><section className="preview-panel"><div className="panel-label"><span><Icon name="eye" size={14}/> PREVIEW</span><span className="live"><i/> Live preview</span></div><div className="preview-scroll"><article ref={preview} className="markdown-preview" style={{ fontSize }}><ReactMarkdown remarkPlugins={[remarkGfm]}>{active.content || '*Your words will come to life here.*'}</ReactMarkdown></article></div></section></div> : <div className="empty-state"><Icon name="file" size={40}/><h2>A fresh start awaits</h2><p>Create a document or upload your Markdown files.</p><button className="button primary" onClick={create}><Icon name="plus"/> New document</button></div>}
          <div className="editor-status"><span><span className="status-dot"/> {saveFailed ? 'Browser storage unavailable or full. Download your documents to keep them.' : active ? 'Saved in this browser · available next visit' : 'Ready when you are'}</span><div><span>{words} words</span><span>{active?.content.length || 0} characters</span><span>Markdown</span><span>UTF-8</span></div></div>
          {sharing && <ShareDialog document={sharing} onClose={() => setSharing(null)}/>}
          {notice && <div className="toast" role="status">
            <span>{notice.message}</span>
            {notice.download && <a href={notice.download.url} download={notice.download.filename}>Save PDF</a>}
            <button aria-label="Dismiss notification" onClick={() => setNotice(null)}>×</button>
          </div>}
        </div>
      </main>
    </div>
    <footer className="footer"><span>© {new Date().getFullYear()} <a href="https://www.appsthatmatter.uk" target="_blank" rel="noreferrer">Apps That Matter</a></span><nav className="footer-legal" aria-label="Website information"><DesktopSetupLink/><button onClick={() => setLegalSection('privacy')}>Privacy</button><button onClick={() => setLegalSection('disclaimer')}>Disclaimer</button></nav><span>Made with care. Open for everyone. <span>↗</span></span></footer>
    <LegalDialog section={legalSection} onClose={() => setLegalSection(null)}/>
    {dragging && <div className="drop-overlay"><div><Icon name="upload" size={42}/><h2>Make room for your ideas.</h2><p>Drop your Markdown files to open them together.</p><small>.md, .markdown, .txt · up to 2 MB per file</small></div></div>}
  </div>;
}
