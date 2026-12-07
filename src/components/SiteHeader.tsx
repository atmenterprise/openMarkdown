import { ArrowUpRight, Coffee } from 'lucide-react';
import Brand from './Brand';
import DesktopSetupLink from './DesktopSetupLink';
import Button from './ui/Button';

/** Top bar for the pages around the editor (shared documents, desktop setup). The editor itself uses a sidebar. */
export default function SiteHeader({ editorHref, desktopSetupCurrent }: { editorHref: string; desktopSetupCurrent?: boolean }) {
  return <header className="sticky top-0 z-40 border-b border-border bg-bg/80 backdrop-blur-md">
    <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
      <Brand href={editorHref}/>
      <nav className="flex items-center gap-1" aria-label="Site">
        <span className="hidden sm:contents"><DesktopSetupLink current={desktopSetupCurrent}/></span>
        <Button asChild variant="ghost" size="sm" className="hidden md:inline-flex">
          <a href="https://buymeacoffee.com/atmenterpr4" target="_blank" rel="noreferrer">
            <Coffee aria-hidden="true"/>Support<ArrowUpRight className="text-muted" aria-hidden="true"/>
          </a>
        </Button>
        <Button asChild variant="primary" size="sm" className="ml-1"><a href={editorHref}>Open editor</a></Button>
      </nav>
    </div>
  </header>;
}
