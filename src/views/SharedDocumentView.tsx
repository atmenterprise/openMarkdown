import { useEffect, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Eye, TriangleAlert } from 'lucide-react';
import FrontmatterCard from '../components/FrontmatterCard';
import SiteHeader from '../components/SiteHeader';
import { readFrontmatter } from '../lib/frontmatter';
import { readShareLink } from '../lib/shareLink';
import type { SharedDocument } from '../lib/shareLink';

export default function SharedDocumentView({ hash }: { hash: string }) {
  const [shared, setShared] = useState<SharedDocument | null>(null);
  const [invalid, setInvalid] = useState(false);
  const front = shared && readFrontmatter(shared.content);
  const editorUrl = window.location.pathname + window.location.search;

  useEffect(() => {
    let active = true;
    void readShareLink(hash).then(document => {
      if (active) setShared(document);
    }, () => {
      if (active) setInvalid(true);
    });
    return () => { active = false; };
  }, [hash]);

  return <div className="min-h-dvh bg-bg">
    <SiteHeader editorHref={editorUrl}/>
    <main className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6 sm:py-12">
      <div className="mb-6 flex flex-wrap items-center gap-3 border-b border-border pb-5">
        <h1 className="min-w-0 text-lg font-semibold tracking-tight [overflow-wrap:anywhere]">{shared?.name ?? 'Shared document'}</h1>
        {shared && <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-2.5 py-0.5 text-xs text-muted"><Eye className="size-3.5" aria-hidden="true"/>Read-only</span>}
      </div>
      {shared && <p className="mb-8 flex items-start gap-2.5 rounded-lg border border-warning/30 bg-warning/8 px-3.5 py-2.5 text-[13px]">
        <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true"/>
        This is a public website. Only forward this link if the document contains no confidential information.
      </p>}
      {front && <FrontmatterCard frontmatter={front}/>}
      {shared ? <article className="markdown-preview text-[15px]" onClick={event => {
        const href = event.target instanceof Element ? event.target.closest('a')?.getAttribute('href') : null;
        if (!href?.startsWith('#')) return;
        event.preventDefault();
        const id = href.slice(1);
        const target = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('[id]')).find(node => node.id === id || encodeURIComponent(node.id) === id);
        if (target) {
          target.tabIndex = -1;
          target.focus({ preventScroll: true });
          target.scrollIntoView();
        }
      }}>
        <ReactMarkdown remarkPlugins={[remarkGfm]}>{front ? shared.content.slice(front.bodyStart) : shared.content}</ReactMarkdown>
      </article> : <p role="status" className="py-16 text-center text-sm text-muted">{invalid ? 'This share link is invalid or incomplete. Ask the sender for a new link.' : 'Opening shared document…'}</p>}
    </main>
  </div>;
}
