/**
 * A folder the user opened, as a tree of files and sub-folders.
 *
 * With the File System Access API the tree keeps a handle per file, so Markdown files opened from it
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
  /** Only Markdown files can be opened; the rest are listed for context. */
  markdown: boolean;
  handle?: FileSystemFileHandle;
  file?: File;
};
export type FolderDirectory = { kind: 'directory'; name: string; path: string; children: FolderEntry[] };
export type FolderEntry = FolderFile | FolderDirectory;
export type FolderTree = {
  root: FolderDirectory;
  /** True when `maxFolderEntries` was reached and some entries are missing. */
  truncated: boolean;
  /** Markdown files anywhere in the tree. */
  markdownCount: number;
  /** Present when the folder can be re-read and its files saved. */
  handle?: FileSystemDirectoryHandle;
};

export function isMarkdownFile(name: string) {
  return /\.(md|markdown)$/i.test(name);
}

/** Folders first, then names in natural order ("2.md" before "10.md"), ignoring case. */
function sortTree(directory: FolderDirectory): FolderDirectory {
  directory.children.sort((a, b) => a.kind !== b.kind
    ? (a.kind === 'directory' ? -1 : 1)
    : a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));
  for (const child of directory.children) if (child.kind === 'directory') sortTree(child);
  return directory;
}

function countMarkdown(directory: FolderDirectory): number {
  return directory.children.reduce((sum, child) => sum + (child.kind === 'directory' ? countMarkdown(child) : Number(child.markdown)), 0);
}

const fileEntry = (name: string, path: string, source: { handle?: FileSystemFileHandle; file?: File }): FolderFile =>
  ({ kind: 'file', name, path, markdown: isMarkdownFile(name), ...source });

/** Read a directory handle recursively. A sub-folder that cannot be read is listed empty rather than failing the whole tree. */
export async function readDirectory(handle: FileSystemDirectoryHandle, limit = maxFolderEntries): Promise<FolderTree> {
  let count = 0;
  let truncated = false;
  async function walk(directory: FileSystemDirectoryHandle, path: string): Promise<FolderDirectory> {
    const node: FolderDirectory = { kind: 'directory', name: directory.name, path, children: [] };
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
  return { root, truncated, markdownCount: countMarkdown(root), handle };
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
  return root ? { root: sortTree(root), truncated, markdownCount: countMarkdown(root) } : null;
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
