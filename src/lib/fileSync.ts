/**
 * Live sync between an open document and its file on disk (File System Access API).
 *
 * A `FileLink` remembers what the app last knew about the file. Polling compares `lastModified`
 * first (cheap) and only reads the file when it moved, then compares the text so a touch
 * without a real edit is ignored. The app's own saves raise a lock, bump a write counter and
 * start a short cooldown, so a save is never mistaken for an external change.
 */

import type { MarkdownTab } from '../types';

export const pollInterval = 500;
export const writeCooldown = 300;
/** Consecutive failed checks tolerated before the file is treated as gone (atomic saves briefly remove it). */
const maxFailures = 6;

export type FileLink = {
  readonly handle: FileSystemFileHandle;
  lastKnownModified: number;
  lastKnownContent: string;
  isWritingToDisk: boolean;
  cooldownUntil: number;
  /** Incremented when a save starts, so a check that overlapped the save discards its result. */
  writes: number;
};

export type OpenedFile = { file: File; handle?: FileSystemFileHandle };

export const maxImportBytes = 2 * 1024 * 1024;

/** Read a picked or dropped file into a new tab, linked to the file on disk when there is a handle. */
export async function readTab({ file, handle }: OpenedFile, path?: string) {
  const content = await file.text();
  const tab: MarkdownTab = { id: crypto.randomUUID(), name: file.name, content, isDirty: false, ...(path ? { path } : {}) };
  return { tab, link: handle && createFileLink(handle, file.lastModified, content) };
}

export function createFileLink(handle: FileSystemFileHandle, lastModified: number, content: string): FileLink {
  return { handle, lastKnownModified: lastModified, lastKnownContent: content, isWritingToDisk: false, cooldownUntil: 0, writes: 0 };
}

/**
 * The id of the tab already linked to the file behind `handle`, if any. Names are not enough:
 * two folders can each hold a README.md, and two handles to one file are different objects.
 */
export async function findLinkedTab(links: Readonly<Record<string, FileLink>>, handle: FileSystemFileHandle) {
  for (const [id, link] of Object.entries(links)) {
    if (await link.handle.isSameEntry(handle).catch(() => false)) return id;
  }
  return undefined;
}

/**
 * The id of an unlinked tab that holds exactly this file: same name, same text. Tabs come back from
 * storage after a reload but their file links do not, and browsers without handles never link at all.
 */
export function findUnlinkedCopy(tabs: readonly MarkdownTab[], links: Readonly<Record<string, FileLink>>, name: string, content: string, path?: string) {
  // Two folders can hold identical files with the same name (SKILL.md from a template), so known paths must agree.
  return tabs.find(tab => !links[tab.id] && !tab.draftProject && tab.name === name && tab.content === content && (!path || !tab.path || tab.path === path))?.id;
}

function busy(link: FileLink, writes: number, now = Date.now()) {
  return link.isWritingToDisk || link.writes !== writes || now < link.cooldownUntil;
}

/** Resolve with the new text when the file changed on disk since the last check or save, otherwise null. */
export async function readExternalChange(link: FileLink): Promise<string | null> {
  const writes = link.writes;
  if (busy(link, writes)) return null;
  const file = await link.handle.getFile();
  if (file.lastModified === link.lastKnownModified) return null;
  const content = await file.text();
  if (busy(link, writes)) return null;
  link.lastKnownModified = file.lastModified;
  if (content === link.lastKnownContent) return null;
  link.lastKnownContent = content;
  return content;
}

async function canWrite(handle: FileSystemFileHandle) {
  const descriptor = { mode: 'readwrite' } as const;
  if (!handle.queryPermission || !handle.requestPermission) return true;
  if (await handle.queryPermission(descriptor) === 'granted') return true;
  return await handle.requestPermission(descriptor) === 'granted';
}

/** Write `content` to the linked file. Call from a user gesture: it may ask for write permission. */
export async function writeLinkedFile(link: FileLink, content: string) {
  if (link.isWritingToDisk) throw new Error('A save is already in progress.');
  link.isWritingToDisk = true;
  link.writes++;
  try {
    if (!await canWrite(link.handle)) throw new DOMException('Write permission was not granted.', 'NotAllowedError');
    const writable = await link.handle.createWritable();
    try {
      await writable.write(content);
      await writable.close();
    } catch (error) {
      await writable.abort().catch(() => {});
      throw error;
    }
    const file = await link.handle.getFile();
    link.lastKnownContent = content;
    // If another program wrote between our close() and this read, force the next check to compare text.
    link.lastKnownModified = await file.text() === content ? file.lastModified : -1;
  } finally {
    link.isWritingToDisk = false;
    link.cooldownUntil = Date.now() + writeCooldown;
  }
}

type WatchOptions = {
  onChange: (content: string) => void;
  onUnavailable: (error: unknown) => void;
  interval?: number;
};

/**
 * Poll `link` while the page is visible and check immediately when the window regains focus.
 * Returns a function that stops watching and removes every listener.
 */
export function watchFile(link: FileLink, { onChange, onUnavailable, interval = pollInterval }: WatchOptions) {
  let timer: ReturnType<typeof setInterval> | undefined;
  let checking = false;
  let failures = 0;
  let stopped = false;

  async function check() {
    if (checking || stopped || document.visibilityState !== 'visible') return;
    checking = true;
    try {
      const content = await readExternalChange(link);
      failures = 0;
      if (content !== null && !stopped) onChange(content);
    } catch (error) {
      // Permission loss is final; anything else (mid-rename, mid-write) gets a few more tries.
      const denied = error instanceof DOMException && error.name === 'NotAllowedError';
      if (!stopped && (denied || ++failures >= maxFailures)) {
        stop();
        onUnavailable(error);
      }
    } finally {
      checking = false;
    }
  }
  const onFocus = () => void check();
  function schedule() {
    clearInterval(timer);
    timer = undefined;
    if (stopped || document.visibilityState !== 'visible') return;
    timer = setInterval(onFocus, interval);
    void check();
  }
  function stop() {
    stopped = true;
    clearInterval(timer);
    document.removeEventListener('visibilitychange', schedule);
    window.removeEventListener('focus', onFocus);
  }

  document.addEventListener('visibilitychange', schedule);
  window.addEventListener('focus', onFocus);
  schedule();
  return stop;
}

const markdownTypes = [{ description: 'Markdown', accept: { 'text/markdown': ['.md', '.markdown'], 'text/plain': ['.txt'] } }];

/** Open files with handles when the browser supports it. Resolves null when unsupported so callers can fall back. */
export async function pickFiles(): Promise<OpenedFile[] | null> {
  if (!window.showOpenFilePicker) return null;
  try {
    const handles = await window.showOpenFilePicker({ multiple: true, types: markdownTypes });
    return await Promise.all(handles.map(async handle => ({ file: await handle.getFile(), handle })));
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return [];
    throw error;
  }
}

export type DroppedItems = { files: OpenedFile[]; folders: FileSystemDirectoryHandle[] };

/**
 * Collect dropped files with their handles, and dropped folders when the browser exposes them.
 * Must be called synchronously inside the drop event: the browser empties `dataTransfer.items` once the handler returns.
 */
export function droppedFiles(data: DataTransfer): Promise<DroppedItems> {
  const items = Array.from(data.items).filter(item => item.kind === 'file');
  if (!items.length || !items.every(item => item.getAsFileSystemHandle)) {
    return Promise.resolve({ files: Array.from(data.files, file => ({ file })), folders: [] });
  }
  const pending = items.map(item => ({ file: item.getAsFile(), handle: item.getAsFileSystemHandle!() }));
  const folders: FileSystemDirectoryHandle[] = [];
  return Promise.all(pending.map(async ({ file, handle }) => {
    const entry = await handle.catch(() => null);
    if (entry?.kind === 'directory') {
      folders.push(entry as FileSystemDirectoryHandle);
      return null;
    }
    if (entry?.kind === 'file') {
      const handle = entry as FileSystemFileHandle;
      const opened = await handle.getFile().then(read => ({ file: read, handle }), () => null);
      if (opened) return opened;
    }
    return file && { file };
  })).then(files => ({ files: files.filter((item): item is OpenedFile => Boolean(item)), folders }));
}
