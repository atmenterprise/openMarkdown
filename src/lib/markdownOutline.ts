export type Heading = { text: string; level: number; line: number; offset: number };

const atx = /^ {0,3}(#{1,6})(?:[ \t]+(.*?))?(?:[ \t]+#+)?[ \t]*$/;
const setext = /^ {0,3}(=+|-+)[ \t]*$/;
const fence = /^ {0,3}(`{3,}|~{3,})/;
const blockStart = /^ {0,3}(?:[-+*]\s|\d{1,9}[.)]\s|>|#|`{3}|~{3}|\||<)/;

/** ATX and setext headings outside fenced code, in document order. */
export function listHeadings(source: string): Heading[] {
  const headings: Heading[] = [];
  const lines = source.split('\n');
  let offset = 0;
  let open: string | null = null;
  let paragraph: { text: string; line: number; offset: number } | null = null;
  lines.forEach((raw, index) => {
    const line = raw.replace(/\r$/, '');
    const start = offset;
    offset += raw.length + 1;
    const marker = fence.exec(line)?.[1];
    if (open) {
      if (marker && marker[0] === open[0] && marker.length >= open.length && !line.trim().slice(marker.length).trim()) open = null;
      return;
    }
    if (marker) { open = marker; paragraph = null; return; }
    const heading = atx.exec(line);
    if (heading) {
      headings.push({ text: (heading[2] ?? '').trim(), level: heading[1].length, line: index + 1, offset: start });
      paragraph = null;
      return;
    }
    const underline = setext.exec(line);
    if (underline && paragraph) {
      headings.push({ text: paragraph.text, level: underline[1][0] === '=' ? 1 : 2, line: paragraph.line, offset: paragraph.offset });
      paragraph = null;
      return;
    }
    // Only a single plain line directly above an underline counts as a setext heading here.
    paragraph = line.trim() && !blockStart.test(line) && !/^( {4}|\t)/.test(line) ? { text: line.trim(), line: index + 1, offset: start } : null;
  });
  return headings;
}

/** Heading text as a reader sees it: no Markdown formatting, case or extra spaces. */
export function normalizeHeading(text: string) {
  return text
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[*_~`]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/** Best match for `query`: exact text, then prefix, then substring. `occurrence` counts earlier headings with the same text. */
export function findHeading(headings: Heading[], query: string) {
  const wanted = normalizeHeading(query.replace(/^\s*#+\s*/, ''));
  if (!wanted) return null;
  const names = headings.map(heading => normalizeHeading(heading.text));
  const index = [
    (name: string) => name === wanted,
    (name: string) => name.startsWith(wanted),
    (name: string) => name.includes(wanted),
  ].reduce((found, test) => found !== -1 ? found : names.findIndex(test), -1);
  if (index === -1) return null;
  const occurrence = names.slice(0, index).filter(name => name === names[index]).length;
  return { heading: headings[index], normalized: names[index], occurrence };
}
