/** Create new files in a folder on disk, or pack a draft project as a ZIP for browsers without folder access. */

export type ProjectFile = { /** Slash-separated and relative to the folder it is created in. */ path: string; content: string };
export type CreatedFile = ProjectFile & { handle: FileSystemFileHandle };

/** Thrown before anything is written when some of the files are already there. */
export class FileExistsError extends Error {
  readonly paths: string[];
  constructor(paths: string[]) {
    super(`${paths.join(', ')} already ${paths.length === 1 ? 'exists' : 'exist'}. Nothing was changed.`);
    this.name = 'FileExistsError';
    this.paths = paths;
  }
}

/** Why `name` cannot be one file or folder name on common systems, or null. */
export function fileNameProblem(name: string): string | null {
  if (!name.trim()) return 'Give the file a name.';
  if (name !== name.trim() || /[. ]$/.test(name)) return 'The name cannot start or end with a space, or end with a dot.';
  // eslint-disable-next-line no-control-regex
  if (/[\\/:*?"<>|\u0000-\u001f]/.test(name)) return 'The name cannot contain \\ / : * ? " < > or |.';
  if (name.length > 200) return 'The name is too long.';
  return null;
}

function split(path: string) {
  const parts = path.split('/');
  if (parts.some(part => part === '.' || part === '..' || fileNameProblem(part))) throw new Error(`“${path}” is not a usable file path.`);
  return { folders: parts.slice(0, -1), name: parts.at(-1)! };
}

const errorName = (error: unknown) => error instanceof Error || error instanceof DOMException ? error.name : '';

async function exists(root: FileSystemDirectoryHandle, path: string) {
  const { folders, name } = split(path);
  try {
    let directory = root;
    for (const folder of folders) directory = await directory.getDirectoryHandle(folder);
    await directory.getFileHandle(name);
    return true;
  } catch (error) {
    if (errorName(error) === 'NotFoundError') return false;
    // A file where a folder should be (or the reverse) is in the way just the same.
    if (errorName(error) === 'TypeMismatchError') return true;
    throw error;
  }
}

/** Create `files` below `root`. Never overwrites: if any path is taken, nothing is written. Call from a user gesture. */
export async function createFiles(root: FileSystemDirectoryHandle, files: readonly ProjectFile[]): Promise<CreatedFile[]> {
  if (root.requestPermission && await root.requestPermission({ mode: 'readwrite' }) !== 'granted') {
    throw new DOMException('Write permission was not granted.', 'NotAllowedError');
  }
  const taken: string[] = [];
  for (const file of files) if (await exists(root, file.path)) taken.push(file.path);
  if (taken.length) throw new FileExistsError(taken);
  const created: CreatedFile[] = [];
  for (const file of files) {
    const { folders, name } = split(file.path);
    let directory = root;
    for (const folder of folders) directory = await directory.getDirectoryHandle(folder, { create: true });
    const handle = await directory.getFileHandle(name, { create: true });
    const writable = await handle.createWritable();
    await writable.write(file.content);
    await writable.close();
    created.push({ ...file, handle });
  }
  return created;
}

export async function zipFiles(files: readonly ProjectFile[]): Promise<Blob> {
  const { strToU8, zipSync } = await import('fflate');
  const entries = Object.fromEntries(files.map(file => [file.path, strToU8(file.content)]));
  return new Blob([zipSync(entries) as Uint8Array<ArrayBuffer>], { type: 'application/zip' });
}
