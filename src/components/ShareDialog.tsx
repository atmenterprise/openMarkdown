import { useEffect, useRef, useState } from 'react';
import { Check, Copy, Link2, TriangleAlert } from 'lucide-react';
import Button from './ui/Button';
import { Dialog, DialogClose, DialogContent } from './ui/Dialog';
import { createShareLink } from '../lib/shareLink';
import type { SharedDocument } from '../lib/shareLink';

export default function ShareDialog({ document, onClose }: { document: SharedDocument; onClose: () => void }) {
  const linkField = useRef<HTMLInputElement>(null);
  const [link, setLink] = useState('');
  const [status, setStatus] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    void createShareLink(document, window.location.href).then(url => {
      if (active) setLink(url);
    }, error => {
      if (active) setStatus(error instanceof RangeError
        ? 'This document is too large to share as a link. Download it to share the file instead.'
        : 'Could not create the link in this browser. Download the document to share it as a file.');
    });
    return () => { active = false; };
  }, [document]);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setStatus('Link copied.');
    } catch {
      linkField.current?.focus();
      setStatus('Select and copy the link manually.');
    }
  }

  return <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
    <DialogContent title="Share document" description={<>A read-only snapshot of <strong className="font-medium text-ink">{document.name}</strong>. Later edits won’t appear in it.</>}
      closeLabel="Close sharing"
      footer={<>
        <DialogClose asChild><Button>Close</Button></DialogClose>
        <Button variant="primary" disabled={!link} onClick={() => void copyLink()}>
          {copied ? <Check aria-hidden="true"/> : <Copy aria-hidden="true"/>}{copied ? 'Copied' : 'Copy link'}
        </Button>
      </>}>
      <div className="flex gap-3 rounded-lg border border-warning/30 bg-warning/8 p-3.5">
        <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true"/>
        <div>
          <p className="font-medium">Do not share confidential or sensitive information.</p>
          <p className="mt-0.5 text-muted">This is a public website. Anyone with the link can view and forward this copy of your document. Shared links cannot be revoked.</p>
        </div>
      </div>
      {link && <label className="mt-5 block">
        <span className="mb-1.5 block text-[13px] font-medium">Share link</span>
        <span className="flex h-9 items-center gap-2 rounded-md border border-border bg-bg px-3 focus-within:ring-2 focus-within:ring-ink/20">
          <Link2 className="size-4 shrink-0 text-muted" aria-hidden="true"/>
          <input ref={linkField} readOnly value={link} onFocus={event => event.currentTarget.select()} className="min-w-0 flex-1 bg-transparent font-mono text-xs text-ink outline-none"/>
        </span>
      </label>}
      {!link && !status && <p className="mt-5 text-muted">Creating link…</p>}
      <p role="status" className="mt-3 text-[13px] text-muted empty:hidden">{status}</p>
    </DialogContent>
  </Dialog>;
}
