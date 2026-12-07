import { useState } from 'react';
import { ArrowUpRight, Coffee, Mail } from 'lucide-react';
import Brand from './Brand';
import DesktopSetupLink from './DesktopSetupLink';
import SubscribeDialog from './SubscribeDialog';
import { supportLabel, supportUrl } from '../lib/siteRoutes';
import Button from './ui/Button';

/** Top bar for the pages around the editor (shared documents, desktop setup). The editor itself uses a sidebar. */
export default function SiteHeader({ editorHref, desktopSetupCurrent }: { editorHref: string; desktopSetupCurrent?: boolean }) {
  const [subscribing, setSubscribing] = useState(false);
  return <header className="sticky top-0 z-40 border-b border-border bg-bg/80 backdrop-blur-md">
    <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
      <Brand href={editorHref}/>
      <nav className="flex items-center gap-1" aria-label="Site">
        <span className="hidden sm:contents"><DesktopSetupLink current={desktopSetupCurrent}/></span>
        <Button asChild variant="accent" size="sm">
          <a href={supportUrl} target="_blank" rel="noreferrer" aria-label={supportLabel}>
            <Coffee aria-hidden="true"/><span className="max-sm:hidden">Support</span><ArrowUpRight className="opacity-70 max-sm:hidden" aria-hidden="true"/>
          </a>
        </Button>
        <Button variant="ghost" size="sm" className="hidden sm:inline-flex" onClick={() => setSubscribing(true)}><Mail aria-hidden="true"/>Subscribe</Button>
        <Button asChild variant="primary" size="sm" className="ml-1"><a href={editorHref}>Open editor</a></Button>
      </nav>
    </div>
    <SubscribeDialog open={subscribing} onClose={() => setSubscribing(false)}/>
  </header>;
}
