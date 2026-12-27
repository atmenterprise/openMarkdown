/**
 * YAML frontmatter of skills, subagents and other agent files.
 *
 * Edits are surgical: only the characters of the changed value are replaced, so comments, key order,
 * quoting and line breaks elsewhere in the block survive. Broken YAML is reported and never rewritten.
 */
import { isMap, isScalar, parseDocument, stringify } from 'yaml';

export type TextRange = { start: number; end: number };
export type TextEdit = TextRange & { text: string };
export type Frontmatter = {
  /** Null when the YAML cannot be parsed; `error` then says why. */
  data: Record<string, unknown> | null;
  error: { message: string; offset: number } | null;
  /** Where each top-level value sits in the document. */
  ranges: Record<string, TextRange>;
  /** The YAML between the two `---` lines. */
  yaml: TextRange;
  /** Offset of the first character after the closing `---` line. */
  bodyStart: number;
};

/** Find the `---` block at the top of `source`, or null. A document that merely opens with a thematic break has none. */
function findBlock(source: string) {
  const opening = /^\uFEFF?---[ \t]*\r?\n/.exec(source);
  if (!opening) return null;
  const closing = /^---[ \t]*(?:\r?\n|$)/gm;
  closing.lastIndex = opening[0].length;
  const match = closing.exec(source);
  return match && { yaml: { start: opening[0].length, end: match.index }, bodyStart: match.index + match[0].length };
}

export function readFrontmatter(source: string): Frontmatter | null {
  const block = findBlock(source);
  if (!block) return null;
  const { start, end } = block.yaml;
  const text = source.slice(start, end);
  const document = parseDocument(text);
  const problem = document.errors[0];
  if (problem) {
    // Prose between two thematic breaks can also fail to parse; only a leading `key:` marks real frontmatter.
    if (!/^(?:\s*#.*\n|\s*\n)*[\w-]+[ \t]*:/.test(text)) return null;
    return { ...block, data: null, error: { message: problem.message.split('\n')[0].replace(/ at line \d+, column \d+:?$/, ''), offset: start + problem.pos[0] }, ranges: {} };
  }
  if (document.contents === null) return { ...block, data: {}, error: null, ranges: {} };
  if (!isMap(document.contents)) return null;
  const ranges: Record<string, TextRange> = {};
  for (const { key, value } of document.contents.items) {
    const range = (value as { range?: [number, number, number] | null } | null)?.range;
    if (isScalar(key) && range) ranges[String(key.value)] = { start: start + range[0], end: start + range[1] };
  }
  return { ...block, data: document.toJS() as Record<string, unknown>, error: null, ranges };
}

/** The document without its frontmatter: what a reader sees and what an agent is instructed with. */
export function documentBody(source: string) {
  const block = readFrontmatter(source);
  return block ? source.slice(block.bodyStart) : source;
}

const applyEdit = (source: string, edit: TextEdit) => source.slice(0, edit.start) + edit.text + source.slice(edit.end);

/**
 * The edit that sets a top-level text field, adding the field or the whole block when missing.
 * An empty value removes an existing field when `removeEmpty` is set. Null means the edit is not
 * possible (broken YAML, or a list or map the caller should leave to the text editor) or not needed.
 */
export function setFrontmatterField(source: string, key: string, value: string, { removeEmpty = false } = {}): TextEdit | null {
  const current = readFrontmatter(source);
  const attempt = (scalar: string): TextEdit | null => {
    if (!current) return { start: 0, end: 0, text: `---\n${key}: ${scalar}\n---\n\n` };
    if (!current.data) return null;
    const newline = source.slice(0, current.bodyStart).includes('\r\n') ? '\r\n' : '\n';
    if (!(key in current.data)) {
      // `{}`-style maps are valid YAML but cannot take another line.
      if (/^\s*\{/.test(source.slice(current.yaml.start, current.yaml.end))) return null;
      return { start: current.yaml.end, end: current.yaml.end, text: `${key}: ${scalar}${newline}` };
    }
    const existing = current.data[key];
    const range = current.ranges[key];
    if (!range || (existing !== null && typeof existing === 'object')) return null;
    // An empty value sits right after `key:` or right before a comment; keep both separated from the new text.
    const before = source[range.start - 1] === ':' ? ' ' : '';
    const after = /\r?\n$/.exec(source.slice(range.start, range.end))?.[0] ?? (source[range.end] === '#' ? ' ' : '');
    return { ...range, text: before + scalar + after };
  };

  if (!value && removeEmpty) {
    const range = current?.ranges[key];
    if (!current?.data || !range || (typeof current.data[key] === 'object' && current.data[key] !== null)) return null;
    const keyLine = new RegExp(`^${key.replace(/[^\w-]/g, '\\$&')}[ \\t]*:`, 'gm');
    keyLine.lastIndex = current.yaml.start;
    const match = keyLine.exec(source);
    if (!match || match.index > range.start) return null;
    const lineEnd = source[range.end - 1] === '\n' && range.end > range.start ? range.end : source.indexOf('\n', range.end) + 1;
    return { start: match.index, end: lineEnd, text: '' };
  }
  if (current?.data && current.data[key] === value) return null;
  if (!current && !value) return null;

  // Prefer the plain style people write by hand; fall back to quotes whenever it would not read back the same.
  for (const scalar of [stringify(value, { lineWidth: 0 }).trimEnd(), JSON.stringify(value)]) {
    if (scalar.includes('\n')) continue;
    const edit = attempt(scalar);
    if (!edit) return null;
    if (readFrontmatter(applyEdit(source, edit))?.data?.[key] === value) return edit;
  }
  return null;
}
