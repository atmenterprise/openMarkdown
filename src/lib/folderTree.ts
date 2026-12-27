/**
 * A folder the user opened, as a tree of files and sub-folders.
 *
 * With the File System Access API the tree keeps a handle per file, so files opened from it
 * get live sync and Save. Other browsers give a flat file list from `<input webkitdirectory>`; the
 * tree is rebuilt from each file's `webkitRelativePath` and opened files are read-only copies.
 */

/** Entries read before giving up, so a huge folder (a home directory, a monorepo) cannot freeze the tab. */
export const maxFolderEntries = 5000;
/** Never useful in a Markdown editor and often enormous. */
const ignoredNames = new Set(['.git', 'node_modules', '.DS_Store', 'Thumbs.db']);

export type FolderFile = {
  kind: 'file';
  name: string;
  /** Slash-separated path from the opened folder, including its name. Unique within a tree. */
  path: string;
  /** Markdown and plain-text files can be opened; the rest are listed for context. */
  openable: boolean;
  handle?: FileSystemFileHandle;
  file?: File;
};
export type FolderDirectory = { kind: 'directory'; name: string; path: string; children: FolderEntry[]; /** Present when files can be created here. */ handle?: FileSystemDirectoryHandle };
export type FolderEntry = FolderFile | FolderDirectory;
export type FolderTree = {
  root: FolderDirectory;
  /** True when `maxFolderEntries` was reached and some entries are missing. */
  truncated: boolean;
  /** Files anywhere in the tree that can be opened. */
  openableCount: number;
  /** Present when the folder can be re-read and its files saved. */
  handle?: FileSystemDirectoryHandle;
};

/** Skills and prompts are Markdown or plain text. */
export function isOpenableFile(name: string) {
  return /\.(md|markdown|txt)$/i.test(name);
}

/** Folders first, then names in natural order ("2.md" before "10.md"), ignoring case. */
function sortTree(directory: FolderDirectory): FolderDirectory {
  directory.children.sort((a, b) => a.kind !== b.kind
    ? (a.kind === 'directory' ? -1 : 1)
    : a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));
  for (const child of directory.children) if (child.kind === 'directory') sortTree(child);
  return directory;
}

function countOpenable(directory: FolderDirectory): number {
  return directory.children.reduce((sum, child) => sum + (child.kind === 'directory' ? countOpenable(child) : Number(child.openable)), 0);
}

const fileEntry = (name: string, path: string, source: { handle?: FileSystemFileHandle; file?: File }): FolderFile =>
  ({ kind: 'file', name, path, openable: isOpenableFile(name), ...source });

/** Read a directory handle recursively. A sub-folder that cannot be read is listed empty rather than failing the whole tree. */
export async function readDirectory(handle: FileSystemDirectoryHandle, limit = maxFolderEntries): Promise<FolderTree> {
  let count = 0;
  let truncated = false;
  async function walk(directory: FileSystemDirectoryHandle, path: string): Promise<FolderDirectory> {
    const node: FolderDirectory = { kind: 'directory', name: directory.name, path, children: [], handle: directory };
    try {
      for await (const entry of directory.values()) {
        if (ignoredNames.has(entry.name)) continue;
        if (count >= limit) {
          truncated = true;
          break;
        }
        count++;
        const entryPath = `${path}/${entry.name}`;
        node.children.push(entry.kind === 'directory'
          ? await walk(entry as FileSystemDirectoryHandle, entryPath)
          : fileEntry(entry.name, entryPath, { handle: entry as FileSystemFileHandle }));
      }
    } catch {
      // Keep whatever was listed before the error.
    }
    return node;
  }
  const root = sortTree(await walk(handle, handle.name));
  return { root, truncated, openableCount: countOpenable(root), handle };
}

/** Build a tree from the files of `<input webkitdirectory>`. Returns null when no file carries a folder path. */
export function treeFromFiles(files: readonly File[], limit = maxFolderEntries): FolderTree | null {
  const directories = new Map<string, FolderDirectory>();
  let root: FolderDirectory | undefined;
  let count = 0;
  let truncated = false;
  function directoryAt(path: string): FolderDirectory {
    const existing = directories.get(path);
    if (existing) return existing;
    const slash = path.lastIndexOf('/');
    const node: FolderDirectory = { kind: 'directory', name: path.slice(slash + 1), path, children: [] };
    directories.set(path, node);
    if (slash < 0) root ??= node;
    else {
      directoryAt(path.slice(0, slash)).children.push(node);
      count++;
    }
    return node;
  }
  for (const file of files) {
    const parts = (file.webkitRelativePath || '').split('/').filter(Boolean);
    if (parts.length < 2 || parts.some(part => ignoredNames.has(part))) continue;
    if (count >= limit) {
      truncated = true;
      break;
    }
    count++;
    directoryAt(parts.slice(0, -1).join('/')).children.push(fileEntry(file.name, parts.join('/'), { file }));
  }
  return root ? { root: sortTree(root), truncated, openableCount: countOpenable(root) } : null;
}

/**
 * Ask for a folder with read and write access. Resolves null when the browser has no folder picker,
 * so callers can fall back to `<input webkitdirectory>`, and undefined when the user cancels.
 */
export async function pickFolder(): Promise<FileSystemDirectoryHandle | null | undefined> {
  if (!window.showDirectoryPicker) return null;
  try {
    return await window.showDirectoryPicker({ mode: 'readwrite' });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return undefined;
    throw error;
  }
}

/** Every file below `directory`, in display order. */
export function listFiles(directory: FolderDirectory): FolderFile[] {
  return directory.children.flatMap(child => child.kind === 'directory' ? listFiles(child) : [child]);
}

export function findEntry(root: FolderDirectory, path: string): FolderEntry | undefined {
  if (root.path === path) return root;
  for (const child of root.children) {
    if (child.path === path) return child;
    if (child.kind === 'directory' && path.startsWith(`${child.path}/`)) return findEntry(child, path);
  }
  return undefined;
}

const isSkill = (directory: FolderDirectory) => directory.children.some(child => child.kind === 'file' && /^skill\.md$/i.test(child.name));

/** Where a new skill belongs: beside existing skills, else in `.claude/skills` or `skills`, else the opened folder itself. */
export function skillsDirectory(root: FolderDirectory): FolderDirectory {
  const search = (directory: FolderDirectory, test: (item: FolderDirectory) => boolean): FolderDirectory | undefined => {
    if (test(directory)) return directory;
    for (const child of directory.children) {
      const found = child.kind === 'directory' ? search(child, test) : undefined;
      if (found) return found;
    }
    return undefined;
  };
  return search(root, item => item.children.some(child => child.kind === 'directory' && isSkill(child)))
    ?? search(root, item => /\/(?:\.\w+\/)?skills$/.test(item.path))
    ?? root;
}
