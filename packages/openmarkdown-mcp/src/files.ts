import { readFile, stat } from 'node:fs/promises';
import { basename, resolve } from 'node:path';

/** Same limits as the web app's importer. */
export const maxDocumentBytes = 2 * 1024 * 1024;
const markdownExtension = /\.(md|markdown|txt)$/i;

/** Read a Markdown file for open_in_editor, resolving relative paths against the agent's working directory. */
export async function readMarkdownFile(filePath: string, cwd = process.cwd()) {
  const path = resolve(cwd, filePath);
  if (!markdownExtension.test(path)) throw new Error(`${filePath} is not a Markdown file. Use a .md, .markdown or .txt file.`);
  const info = await stat(path).catch(() => null);
  if (!info?.isFile()) throw new Error(`File not found: ${path}`);
  if (info.size > maxDocumentBytes) throw new Error(`${basename(path)} is larger than 2 MB, the limit openMarkdown accepts.`);
  return { path, name: basename(path), content: await readFile(path, 'utf8') };
}
