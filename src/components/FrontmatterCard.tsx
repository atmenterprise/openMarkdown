import { TriangleAlert } from 'lucide-react';
import type { Frontmatter } from '../lib/frontmatter';

const show = (value: unknown): string => value === null || value === undefined ? '' : typeof value === 'object'
  ? Array.isArray(value) ? value.map(show).join(', ') : Object.entries(value).map(([key, item]) => `${key}: ${show(item)}`).join(', ')
  : String(value);

/** A document's frontmatter above its preview. It sits outside the article, so PDF, Word and HTML exports leave it out. */
export default function FrontmatterCard({ frontmatter }: { frontmatter: Frontmatter }) {
  const entries = Object.entries(frontmatter.data ?? {});
  if (!frontmatter.error && !entries.length) return null;
  return <aside aria-label="Document details" className="mx-auto mb-8 w-full max-w-[720px] rounded-xl border border-border bg-bg px-4 py-3 text-[13px]">
    {frontmatter.error
      ? <p className="flex gap-2"><TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true"/>The details at the top of this document are not valid YAML.</p>
      : <dl className="grid gap-x-4 gap-y-1.5 sm:grid-cols-[8rem_1fr]">
        {entries.map(([key, value]) => <div key={key} className="contents">
          <dt className="truncate text-muted" title={key}>{key}</dt>
          <dd className="min-w-0 [overflow-wrap:anywhere] max-sm:mb-1.5">{show(value) || '—'}</dd>
        </div>)}
      </dl>}
  </aside>;
}
