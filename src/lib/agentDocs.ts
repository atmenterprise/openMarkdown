/** What kind of agent file a document is, and the parts of it (variables, links) the app works with. */
import { documentBody, readFrontmatter } from './frontmatter';

export type DocumentKind = 'skill' | 'subagent' | 'instructions' | 'prompt' | 'document';

export const kindLabels: Record<DocumentKind, string> = {
  skill: 'Skill', subagent: 'Subagent', instructions: 'Agent instructions', prompt: 'Prompt', document: 'Document',
};

export type DocumentRef = { name: string; path?: string; content: string };

export function detectKind({ name, path = name, content }: DocumentRef): DocumentKind {
  if (/^skill\.md$/i.test(name)) return 'skill';
  if (/^(agents|claude|claude\.local|gemini|copilot-instructions)\.md$/i.test(name)) return 'instructions';
  if (/\.prompt\.(md|markdown|txt)$/i.test(name) || /^(system[-_ ]?)?prompt\b/i.test(name) || /(^|\/)prompts?\//i.test(path)) return 'prompt';
  const data = readFrontmatter(content)?.data;
  if (data && 'name' in data && 'description' in data && (/(^|\/)agents\//i.test(path) || 'tools' in data || 'model' in data)) return 'subagent';
  return 'document';
}

/** `pdf-forms/SKILL.md` rather than one of many tabs all called SKILL.md. */
export function documentLabel({ name, path }: Pick<DocumentRef, 'name' | 'path'>) {
  const parent = path?.split('/').at(-2);
  return parent && /^(skill|readme|agents|claude|index|reference)\.(md|markdown)$/i.test(name) ? `${parent}/${name}` : name;
}

const variable = /\{\{\s*([A-Za-z_][\w.-]*)\s*\}\}/g;

/** Names used as `{{name}}`, in order of first use. */
export function findVariables(text: string) {
  return [...new Set(Array.from(text.matchAll(variable), match => match[1]))];
}

/** Fill `{{name}}` placeholders in one pass, so a value that itself contains `{{…}}` is left as typed. */
export function fillVariables(text: string, values: Readonly<Record<string, string>>) {
  return text.replace(variable, (whole, name: string) => Object.hasOwn(values, name) ? values[name] : whole);
}

export type FileReference = { path: string; offset: number; /** False for a path only mentioned in `code`, which may be an example. */ link: boolean };

/** Same length, with fenced code blanked out, so offsets still match the source. */
function withoutFences(source: string) {
  let open: string | null = null;
  return source.split('\n').map(line => {
    const marker = /^ {0,3}(`{3,}|~{3,})/.exec(line)?.[1];
    if (open) {
      if (marker && marker[0] === open[0] && marker.length >= open.length) open = null;
      return ' '.repeat(line.length);
    }
    if (marker) {
      open = marker;
      return ' '.repeat(line.length);
    }
    return line;
  }).join('\n');
}

function decode(path: string) {
  try { return decodeURIComponent(path); } catch { return path; }
}

/** Relative files a document points to: Markdown links, plus `references/…`-style paths written as inline code. */
export function findFileReferences(source: string): FileReference[] {
  const bodyStart = source.length - documentBody(source).length;
  const text = ' '.repeat(bodyStart) + withoutFences(source.slice(bodyStart));
  const found = new Map<string, FileReference>();
  const add = (raw: string, offset: number, link: boolean) => {
    const path = decode(raw.replace(/[?#].*$/, '')).replace(/^\.\//, '');
    if (!path || /^(?:[a-z][\w+.-]*:|\/)/i.test(path)) return;
    const known = found.get(path);
    if (!known) found.set(path, { path, offset, link });
    else if (link) known.link = true;
  };
  for (const match of text.matchAll(/\]\(\s*(?:<([^>\n]+)>|([^)\s]+))(?:\s+["'(][^\n]*?)?\s*\)/g)) {
    // `[text](url)` inside inline code is an example, not a link.
    const lineStart = text.lastIndexOf('\n', match.index) + 1;
    if ((text.slice(lineStart, match.index).split('`').length - 1) % 2) continue;
    add(match[1] ?? match[2], match.index + match[0].indexOf(match[1] ?? match[2]), true);
  }
  for (const match of text.matchAll(/`((?:\.\/)?(?:references?|scripts|assets|examples)\/[\w./-]+\.\w+)`/g)) add(match[1], match.index + 1, false);
  return [...found.values()].sort((a, b) => a.offset - b.offset);
}

/** Join a relative path onto a folder path. Null when it climbs out of the opened folder. */
export function resolvePath(directory: string, relative: string) {
  const parts = directory.split('/').filter(Boolean);
  for (const part of relative.split('/')) {
    if (part === '..') {
      if (parts.length <= 1) return null;
      parts.pop();
    } else if (part && part !== '.') parts.push(part);
  }
  return parts.join('/');
}

export const parentPath = (path: string) => path.slice(0, Math.max(0, path.lastIndexOf('/')));

/** Rough token count for a size hint; real tokenizers differ by model. */
export const estimateTokens = (text: string) => Math.ceil(text.length / 4);
