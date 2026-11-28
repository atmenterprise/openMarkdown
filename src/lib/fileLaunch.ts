import type { OpenedFile } from './fileSync';

/** Receive files the OS opened with the installed PWA ("Open with → OpenMarkdown"), keeping their handles. */
export function listenForFileLaunches(onLaunch: (files: OpenedFile[], unavailable: number) => Promise<void>) {
  let pending = Promise.resolve();
  window.launchQueue?.setConsumer(({ files }) => {
    const handles = (files ?? []).filter((handle): handle is FileSystemFileHandle => handle.kind === 'file');
    if (!handles.length) return;
    pending = pending.catch(() => {}).then(async () => {
      const results = await Promise.allSettled(handles.map(async handle => ({ file: await handle.getFile(), handle })));
      const readable = results.flatMap(result => result.status === 'fulfilled' ? [result.value] : []);
      await onLaunch(readable, handles.length - readable.length);
    });
  });
}
