export type DiffLine = { type: 'same' | 'add' | 'remove'; text: string };

/** Above this many comparisons the middle is shown as one block removed and one added, so a huge rewrite cannot freeze the page. */
const maxCells = 4_000_000;

/** Line-by-line difference between two texts (longest common subsequence). */
export function diffLines(before: string, after: string): DiffLine[] {
  const a = before.split('\n');
  const b = after.split('\n');
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  let tail = 0;
  while (tail < a.length - start && tail < b.length - start && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail++;
  const left = a.slice(start, a.length - tail);
  const right = b.slice(start, b.length - tail);
  const same = (lines: string[]): DiffLine[] => lines.map(text => ({ type: 'same', text }));
  const middle: DiffLine[] = [];
  let i = 0;
  let j = 0;
  if (left.length * right.length <= maxCells) {
    const width = right.length + 1;
    const lengths = new Uint32Array((left.length + 1) * width);
    for (let row = left.length - 1; row >= 0; row--) {
      for (let column = right.length - 1; column >= 0; column--) {
        lengths[row * width + column] = left[row] === right[column]
          ? lengths[(row + 1) * width + column + 1] + 1
          : Math.max(lengths[(row + 1) * width + column], lengths[row * width + column + 1]);
      }
    }
    while (i < left.length && j < right.length) {
      if (left[i] === right[j]) {
        middle.push({ type: 'same', text: left[i++] });
        j++;
      } else if (lengths[(i + 1) * width + j] >= lengths[i * width + j + 1]) middle.push({ type: 'remove', text: left[i++] });
      else middle.push({ type: 'add', text: right[j++] });
    }
  }
  while (i < left.length) middle.push({ type: 'remove', text: left[i++] });
  while (j < right.length) middle.push({ type: 'add', text: right[j++] });
  return [...same(a.slice(0, start)), ...middle, ...same(a.slice(a.length - tail))];
}

/** Web hosts that `after` mentions and `before` did not: worth a look before accepting a model's edit. */
export function newHosts(before: string, after: string) {
  const hosts = (text: string) => new Set(Array.from(text.matchAll(/(?:https?:)?\/\/([\w.-]+\.[a-z]{2,}|\d+(?:\.\d+){3})/gi), match => match[1].toLowerCase()));
  const known = hosts(before);
  return [...hosts(after)].filter(host => !known.has(host));
}
