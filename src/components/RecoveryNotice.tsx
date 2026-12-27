import { useState } from 'react';
import { ArrowUpRight, X } from 'lucide-react';
import Button from './ui/Button';
import { recoveryUrl, siteHost } from '../lib/siteRoutes';
import { readStored, storageKeys, writeStored } from '../lib/storage';

/** Browser storage did not move with the site from its old address, so point people to the page that can still read it. */
export default function RecoveryNotice() {
  const [hidden, setHidden] = useState(() => window.location.hostname !== siteHost || readStored(storageKeys.recoveryNotice) === 'dismissed');
  if (hidden) return null;
  return <aside aria-label="We have moved" className="mb-6 flex items-start gap-3 rounded-xl border border-border bg-surface px-4 py-3 text-[13px]">
    <p className="min-w-0 flex-1"><span className="font-medium">Missing documents from before?</span> <span className="text-muted">openMarkdown has a new address, and saved documents stayed at the old one. If you installed the app, install it again from here.</span>{' '}
      <a href={recoveryUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-medium underline underline-offset-2">Get them back<ArrowUpRight className="size-3" aria-hidden="true"/></a></p>
    <Button variant="subtle" size="icon-sm" aria-label="Dismiss" onClick={() => { writeStored(storageKeys.recoveryNotice, 'dismissed'); setHidden(true); }}><X aria-hidden="true"/></Button>
  </aside>;
}
