import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { findLinkedTab, findUnlinkedCopy, maxImportBytes, readTab } from '../lib/fileSync';
import { findEntry, pickFolder, readDirectory } from '../lib/folderTree';
import { createFiles } from '../lib/projectFiles';
import type { Dispatch, RefObject, SetStateAction } from 'react';
import type { FileLink } from '../lib/fileSync';
import type { FolderFile, FolderTree } from '../lib/folderTree';
import type { ProjectFile } from '../lib/projectFiles';
import type { MarkdownTab } from '../types';

/** A folder open in the sidebar, with its view state. Lives for this visit only: its handles cannot go into localStorage. */
export type OpenFolder = {
  id: string;
  tree: FolderTree;
  /** False when the user collapsed the folder's whole section. */
  open: boolean;
  /** Sub-folder paths the user expanded. */
  expanded: ReadonlySet<string>;
  /** Tabs opened from this folder, keyed by file path, so clicking the file again reuses its tab. */
  tabs: Record<string, string>;
};

type Options = {
  tabsRef: RefObject<MarkdownTab[]>;
  linksRef: RefObject<Record<string, FileLink>>;
  setTabs: Dispatch<SetStateAction<MarkdownTab[]>>;
  setLinks: Dispatch<SetStateAction<Record<string, FileLink>>>;
  selectTab: (id: string) => void;
  notify: (message: string) => void;
  setBusy: (busy: boolean) => void;
  showSidebar: () => void;
};

const withoutTab = (folder: OpenFolder, tabId: string): OpenFolder => Object.values(folder.tabs).includes(tabId)
  ? { ...folder, tabs: Object.fromEntries(Object.entries(folder.tabs).filter(([, id]) => id !== tabId)) }
  : folder;

/** Every folder from the root down to the file at `path`, so the tree can be opened to show it. */
function ancestors(path: string) {
  const parts = path.split('/').slice(0, -1);
  return parts.map((_, index) => parts.slice(0, index + 1).join('/')).slice(1);
}

/** The folders open in the sidebar, and opening, creating and re-reading files in them. */
export function useFolders({ tabsRef, linksRef, setTabs, setLinks, selectTab, notify, setBusy, showSidebar }: Options) {
  const [folders, setFolders] = useState<OpenFolder[]>([]);
  const foldersRef = useRef(folders);
  useLayoutEffect(() => { foldersRef.current = folders; });

  const updateFolder = useCallback((id: string, change: (folder: OpenFolder) => OpenFolder) => {
    setFolders(prev => prev.map(folder => folder.id === id ? change(folder) : folder));
  }, []);
  const addFolder = useCallback((tree: FolderTree) => {
    const folder: OpenFolder = { id: crypto.randomUUID(), tree, open: true, expanded: new Set(), tabs: {} };
    // Also visible at once to code that continues with the new folder before React renders.
    foldersRef.current = [...foldersRef.current, folder];
    setFolders(prev => [...prev, folder]);
    showSidebar();
    if (tree.truncated) notify(`${tree.root.name} is very large, so only its first files are listed.`);
    return folder.id;
  }, [notify, showSidebar]);

  /** Resolves with the folder's id, or null when it could not be read. */
  const loadFolder = useCallback(async (handle: FileSystemDirectoryHandle, quiet = false) => {
    // Opening a folder that is already listed just brings its section back into view.
    for (const open of foldersRef.current) {
      if (open.tree.handle && await open.tree.handle.isSameEntry(handle).catch(() => false)) {
        updateFolder(open.id, folder => ({ ...folder, open: true }));
        showSidebar();
        if (!quiet) notify(`${handle.name} is already open in the sidebar.`);
        return open.id;
      }
    }
    setBusy(true);
    try {
      return addFolder(await readDirectory(handle));
    } catch {
      notify(`Could not read the folder ${handle.name}. Check that the browser may access it, then try again.`);
      return null;
    } finally {
      setBusy(false);
    }
  }, [addFolder, notify, setBusy, showSidebar, updateFolder]);
  const loadFolders = useCallback(async (handles: FileSystemDirectoryHandle[]) => {
    // One at a time, so a folder dropped twice is still recognised as already open.
    for (const handle of handles) await loadFolder(handle);
  }, [loadFolder]);

  /** Re-read a folder to pick up files added, renamed or removed on disk. Expanded folders and open tabs are kept. */
  const refreshFolder = useCallback(async (id: string, quiet = false) => {
    const folder = foldersRef.current.find(item => item.id === id);
    if (!folder?.tree.handle) return;
    // Reading an open folder never throws for a missing root, it just comes back empty; ask for one entry to tell the two apart.
    try {
      await folder.tree.handle.values().next();
      const tree = await readDirectory(folder.tree.handle);
      updateFolder(id, current => ({ ...current, tree }));
    } catch {
      if (!quiet) notify(`Could not reload ${folder.tree.root.name}. It may have been moved or deleted.`);
    }
  }, [notify, updateFolder]);

  /** Coming back from another program is when files are most likely to have been added or removed. */
  useEffect(() => {
    const onFocus = () => { for (const folder of foldersRef.current) if (Object.keys(folder.tabs).length) void refreshFolder(folder.id, true); };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [refreshFolder]);

  const openFolderFile = useCallback(async (folderId: string, entry: FolderFile) => {
    const existing = foldersRef.current.find(folder => folder.id === folderId)?.tabs[entry.path];
    if (existing && tabsRef.current.some(tab => tab.id === existing)) {
      selectTab(existing);
      return;
    }
    const remember = (id: string) => updateFolder(folderId, folder => ({ ...folder, tabs: { ...folder.tabs, [entry.path]: id } }));
    try {
      // The same file may already be open from the file picker, a drop or another open folder.
      const linkedTab = entry.handle && await findLinkedTab(linksRef.current, entry.handle);
      if (linkedTab) {
        remember(linkedTab);
        setTabs(prev => prev.map(tab => tab.id === linkedTab && !tab.path ? { ...tab, path: entry.path } : tab));
        selectTab(linkedTab);
        return;
      }
      const file = entry.handle ? await entry.handle.getFile() : entry.file;
      if (!file) throw new Error('No file');
      if (file.size > maxImportBytes) {
        notify(`${entry.name} is larger than 2 MB, so it cannot be opened.`);
        return;
      }
      const { tab, link } = await readTab({ file, handle: entry.handle }, entry.path);
      const id = findUnlinkedCopy(tabsRef.current, linksRef.current, tab.name, tab.content, entry.path) ?? tab.id;
      if (link) setLinks(prev => ({ ...prev, [id]: link }));
      setTabs(prev => id === tab.id ? [...prev, tab] : prev.map(item => item.id === id ? { ...item, path: entry.path } : item));
      remember(id);
      selectTab(id);
    } catch {
      notify(`Could not open ${entry.name}. It may have been moved or deleted; reload the folder and try again.`);
    }
  }, [linksRef, notify, selectTab, setLinks, setTabs, tabsRef, updateFolder]);

  /** Create files in an open folder, show them in its tree and open the first one. Throws, having written nothing, when a file exists. */
  const createInFolder = useCallback(async (folderId: string, files: readonly ProjectFile[]) => {
    const folder = foldersRef.current.find(item => item.id === folderId);
    if (!folder?.tree.handle) throw new Error('This folder is read-only in this browser.');
    const created = await createFiles(folder.tree.handle, files);
    const tree = await readDirectory(folder.tree.handle);
    const root = tree.root.path;
    updateFolder(folderId, current => ({ ...current, tree, open: true, expanded: new Set([...current.expanded, ...created.flatMap(file => ancestors(`${root}/${file.path}`))]) }));
    const first = created[0];
    const path = `${root}/${first.path}`;
    const entry = findEntry(tree.root, path);
    await openFolderFile(folderId, entry?.kind === 'file' ? entry : { kind: 'file', name: first.path.split('/').at(-1)!, path, openable: true, handle: first.handle });
    return created;
  }, [openFolderFile, updateFolder]);

  /** Ask for a folder and open it. Null when the user cancelled; undefined when the browser cannot do it. */
  const chooseFolder = useCallback(async (quiet = false) => {
    const handle = await pickFolder();
    if (handle === null) return undefined;
    return handle ? loadFolder(handle, quiet) : null;
  }, [loadFolder]);

  const forgetTab = useCallback((tabId: string) => setFolders(prev => prev.map(folder => withoutTab(folder, tabId))), []);
  const closeFolder = useCallback((id: string) => setFolders(prev => prev.filter(folder => folder.id !== id)), []);

  return { folders, addFolder, loadFolder, loadFolders, chooseFolder, updateFolder, refreshFolder, openFolderFile, createInFolder, forgetTab, closeFolder };
}
