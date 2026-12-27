/**
 * Offline checks for agent files. Errors come from the Agent Skills specification
 * (agentskills.io/specification); warnings from Anthropic's skill authoring guide.
 */
import { findFileReferences } from './agentDocs';
import { readFrontmatter, setFrontmatterField } from './frontmatter';
import type { DocumentKind } from './agentDocs';
import type { TextEdit } from './frontmatter';

export const maxNameLength = 64;
export const maxDescriptionLength = 1024;
export const maxCompatibilityLength = 500;
export const maxBodyLines = 500;

export type Check = {
  id: string;
  severity: 'error' | 'warning';
  message: string;
  /** Where to put the caret for "Go to". */
  offset: number;
  fix?: { label: string; edit: TextEdit };
  /** Relative path of a linked file that does not exist, so the app can offer to create it. */
  missingFile?: string;
};

export type CheckContext = {
  kind: DocumentKind;
  /** Name of the folder holding SKILL.md, when known. */
  folderName?: string;
  /** Whether a path relative to the document exists; undefined when the app cannot tell. */
  fileExists?: (path: string) => boolean | undefined;
  /** Text of a relative file, when the app already has it. */
  readFile?: (path: string) => string | undefined;
};

/** Lowercase letters, digits and single hyphens, as the specification requires. */
export function toSkillName(text: string) {
  return text.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+/, '').slice(0, maxNameLength).replace(/-+$/, '');
}

/** Why `name` is not a valid skill name, or null. */
export function skillNameProblem(name: string): string | null {
  if (!name) return 'Give it a name.';
  if (name.length > maxNameLength) return `The name can have at most ${maxNameLength} characters.`;
  if (!/^[a-z0-9-]+$/.test(name)) return 'Use only lowercase letters, numbers and hyphens in the name.';
  if (/^-|-$/.test(name)) return 'The name cannot start or end with a hyphen.';
  if (name.includes('--')) return 'The name cannot contain two hyphens in a row.';
  return null;
}

const hasXmlTag = (text: string) => /<\/?[a-z][^>]*>/i.test(text);

export function checkDocument(source: string, { kind, folderName, fileExists, readFile }: CheckContext): Check[] {
  const checks: Check[] = [];
  const add = (severity: Check['severity'], id: string, message: string, offset: number, extra: Partial<Check> = {}) =>
    checks.push({ id, severity, message, offset, ...extra });
  const front = readFrontmatter(source);
  const wantsFields = kind === 'skill' || kind === 'subagent';
  if (front?.error) add('error', 'yaml', `The details block is not valid YAML: ${front.error.message}`, front.error.offset);

  if (wantsFields && !front?.error) {
    const data = front?.data ?? {};
    const at = (key: string) => front?.ranges[key]?.start ?? front?.yaml.start ?? 0;
    const fixName = (label: string, value: string) => {
      const edit = value ? setFrontmatterField(source, 'name', value) : null;
      return edit ? { fix: { label, edit } } : {};
    };

    const name = data.name;
    if (name === undefined || name === null || name === '') {
      const suggested = toSkillName(folderName ?? '');
      add('error', 'name-missing', 'Add a name.', at('name'), suggested ? fixName(`Use “${suggested}”`, suggested) : {});
    } else if (typeof name !== 'string') {
      add('error', 'name-text', 'The name must be text. Put it in quotes.', at('name'), fixName('Add quotes', String(name)));
    } else {
      const problem = skillNameProblem(name);
      const valid = toSkillName(name);
      if (problem) add('error', 'name-format', problem, at('name'), fixName(`Change to “${valid}”`, valid));
      else if (kind === 'skill' && folderName && folderName !== name) {
        add('error', 'name-folder', `The name must match its folder, “${folderName}”.`, at('name'),
          skillNameProblem(folderName) ? {} : fixName(`Change to “${folderName}”`, folderName));
      }
      if (/claude|anthropic/i.test(name)) add('warning', 'name-reserved', 'Claude does not accept skill names containing “claude” or “anthropic”.', at('name'));
      if (hasXmlTag(name)) add('warning', 'name-xml', 'Claude does not accept XML tags in the name.', at('name'));
    }

    const description = data.description;
    if (typeof description !== 'string' || !description.trim()) {
      add('error', 'description-missing', 'Describe what it does and when to use it. Agents choose by this text.', at('description'));
    } else {
      const offset = at('description');
      if (description.length > maxDescriptionLength) {
        add('error', 'description-length', `The description has ${description.length} characters; the limit is ${maxDescriptionLength}.`, offset);
      }
      // Phrases the user might say are often quoted, and those may well use “my” or “you”.
      const prose = description.replace(/"[^"]*"|“[^”]*”|(?<!\w)'[^']*'(?!\w)/g, '');
      if (!/\b(?:when|whenever|use (?:this |it )?(?:skill |agent )?(?:for|if|to|after|before))\b/i.test(prose)) {
        add('warning', 'description-when', 'Say when to use it, for example “Use when the user asks for…”.', offset);
      }
      if (/\bI(?:'|’|\b)|\b(?:my|we|our|you|your)\b/.test(prose)) {
        add('warning', 'description-person', 'Write the description in the third person: “Creates reports”, not “I can create reports”.', offset);
      }
      if (hasXmlTag(description)) add('warning', 'description-xml', 'Claude does not accept XML tags in the description.', offset);
    }

    if (kind === 'skill' && typeof data.compatibility === 'string' && data.compatibility.length > maxCompatibilityLength) {
      add('error', 'compatibility-length', `Compatibility has ${data.compatibility.length} characters; the limit is ${maxCompatibilityLength}.`, at('compatibility'));
    }
  }

  const bodyStart = front?.bodyStart ?? 0;
  const body = source.slice(bodyStart);
  if (kind !== 'document' && !body.trim()) add('warning', 'body-empty', 'Add the instructions the agent should follow.', source.length);

  if (kind === 'skill') {
    const lines = body.trimEnd().split('\n').length;
    if (lines > maxBodyLines) add('warning', 'body-length', `The instructions have ${lines} lines. Keep them under ${maxBodyLines} and move detail into references/.`, bodyStart);
    const windows = /`(?:\.\\)?(?:references?|scripts|assets|examples)\\[^`\n]+`|\]\((?!https?:)[\w.-]+\\[^)\n]+\)/.exec(body);
    if (windows) add('warning', 'windows-path', 'Use forward slashes in file paths so they work everywhere.', bodyStart + windows.index);
  }

  const references = findFileReferences(source);
  const direct = new Set(references.map(reference => reference.path));
  for (const { path, offset, link } of references) {
    if (fileExists?.(path) === false) {
      // A path in `code` may be an example, so only a real link is certainly broken.
      add(link && kind === 'skill' ? 'error' : 'warning', `missing:${path}`, `${path} does not exist.`, offset, { missingFile: path });
      continue;
    }
    if (kind !== 'skill' || !/\.(md|markdown)$/i.test(path)) continue;
    const text = readFile?.(path);
    if (text === undefined) continue;
    const folder = path.includes('/') ? path.slice(0, path.lastIndexOf('/') + 1) : '';
    const nested = findFileReferences(text).find(item => item.link && !direct.has(folder + item.path) && !direct.has(item.path) && !item.path.startsWith('..'));
    if (nested) add('warning', `nested:${path}`, `${path} links on to ${nested.path}. Link it from SKILL.md too, or agents may miss it.`, offset);
  }
  return checks.sort((a, b) => Number(a.severity === 'warning') - Number(b.severity === 'warning'));
}
