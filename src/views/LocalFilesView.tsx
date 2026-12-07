import { ArrowRight, Info, Laptop, Monitor, Terminal } from 'lucide-react';
import SiteHeader from '../components/SiteHeader';
import Button from '../components/ui/Button';
import type { ReactNode } from 'react';

const platforms = [
  { name: 'Windows', icon: Monitor, fileManager: 'File Explorer', action: 'Right-click the Markdown file. Choose Open with, then OpenMarkdown. If needed, select Choose another app.' },
  { name: 'macOS', icon: Laptop, fileManager: 'Finder', action: 'Control-click the Markdown file. Choose Open With, then OpenMarkdown.' },
  { name: 'Linux', icon: Terminal, fileManager: 'Your file manager', action: 'Right-click the Markdown file. Choose Open With, then OpenMarkdown. Menu wording and availability vary by desktop environment.' },
];

function Step({ id, number, title, children, figure }: { id: string; number?: number; title: string; children: ReactNode; figure?: ReactNode }) {
  return <section className="grid items-center gap-6 border-t border-border py-10 md:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)] md:gap-10" aria-labelledby={id}>
    <div className={figure ? undefined : 'md:col-span-2'}>
      <h2 id={id} className="mb-3 flex items-center gap-3 text-xl font-semibold tracking-tight">
        {number && <span className="grid size-7 shrink-0 place-items-center rounded-full bg-primary text-[13px] font-semibold text-primary-ink" aria-hidden="true">{number}</span>}
        {title}
      </h2>
      <div className="space-y-3 text-sm leading-relaxed text-muted [&_strong]:font-medium [&_strong]:text-ink">{children}</div>
    </div>
    {figure}
  </section>;
}

function Figure({ src, width, height, alt, caption, lazy }: { src: string; width: number; height: number; alt: string; caption: ReactNode; lazy?: boolean }) {
  return <figure className="overflow-hidden rounded-xl border border-border bg-surface shadow-soft">
    <img className="block h-auto w-full" src={src} width={width} height={height} alt={alt} loading={lazy ? 'lazy' : undefined}/>
    <figcaption className="border-t border-border px-4 py-2.5 text-xs text-muted [&_strong]:font-medium [&_strong]:text-ink">{caption}</figcaption>
  </figure>;
}

export default function LocalFilesView() {
  return <div className="min-h-dvh bg-bg">
    <SiteHeader editorHref="./" desktopSetupCurrent/>
    <main className="mx-auto w-full max-w-5xl px-4 pb-20 sm:px-6">
      <header className="py-14 sm:py-20">
        <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-1 text-xs font-medium text-muted">
          <span className="size-1.5 rounded-full bg-accent-ink"/>Desktop setup
        </p>
        <h1 className="max-w-2xl text-4xl font-semibold tracking-tight text-balance sm:text-5xl">Open Markdown files from your desktop</h1>
        <p className="mt-5 max-w-xl text-base leading-relaxed text-muted">Open <code className="rounded bg-code px-1.5 py-0.5 font-mono text-[0.9em] text-ink">.md</code> and <code className="rounded bg-code px-1.5 py-0.5 font-mono text-[0.9em] text-ink">.markdown</code> files straight from your file manager. Your document is read on your device.</p>
        <Button asChild variant="primary" size="md" className="mt-8"><a href="./">Open editor<ArrowRight aria-hidden="true"/></a></Button>
      </header>

      <aside className="mb-4 flex gap-3 rounded-xl border border-border bg-surface p-4 text-sm leading-relaxed" aria-label="Desktop browser compatibility">
        <Info className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden="true"/>
        <p><strong className="font-medium">Supported browsers.</strong> <span className="text-muted"><strong className="font-medium text-ink">Open with → OpenMarkdown</strong> works after you install OpenMarkdown from desktop <strong className="font-medium text-ink">Google Chrome</strong> or <strong className="font-medium text-ink">Microsoft Edge</strong>. In Safari, use drag-and-drop or <strong className="font-medium text-ink">Upload files</strong>.</span></p>
      </aside>

      <Step id="desktop-install" number={1} title="Install OpenMarkdown" figure={<Figure src="./desktop-install.png" width={670} height={128}
        alt="OpenMarkdown’s header with the Install app button focused." caption={<>The <strong>Install app</strong> button.</>}/>}>
        <p>Open the editor in desktop Chrome or Microsoft Edge. Select <strong>Install app</strong> at the bottom of the editor’s sidebar or use the install icon in the address bar. Confirm the browser prompt.</p>
        <ul className="list-disc space-y-1 pl-5">
          <li><strong>Chrome</strong> · Menu → Cast, save, and share → Install page as app</li>
          <li><strong>Edge</strong> · Menu → More tools → Apps → Install app</li>
        </ul>
      </Step>

      <Step id="desktop-open" number={2} title="Open a file">
        <p>Find your Markdown file and choose OpenMarkdown from its <strong>Open with</strong> menu. Allow file access if your browser asks.</p>
        <div className="!mt-6 grid gap-3 sm:grid-cols-3">
          {platforms.map(({ name, icon: PlatformIcon, fileManager, action }) => <section key={name} className="rounded-xl border border-border bg-surface p-4">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-ink"><PlatformIcon className="size-4 text-muted" aria-hidden="true"/>{name}</h3>
            <p className="mt-1 text-xs font-medium text-accent-ink">{fileManager}</p>
            <p className="mt-2 text-[13px]">{action}</p>
          </section>)}
        </div>
      </Step>

      <Step id="desktop-preview" number={3} title="Read or edit" figure={<Figure src="./desktop-preview.png" width={640} height={324} lazy
        alt="A local Markdown file displayed in Preview, with Editor and Split controls available." caption={<>A local Markdown file opened in <strong>Preview</strong>.</>}/>}>
        <p>Your file opens in <strong>Preview</strong>. Choose <strong>Editor</strong> to make changes or <strong>Split</strong> to edit and preview side by side.</p>
        <p>If OpenMarkdown doesn’t appear in your file manager, drag the file into the editor or select <strong>Upload files</strong>.</p>
      </Step>

      <Step id="desktop-safari" title="Using Safari or another browser?">
        <p>Safari users on macOS Sonoma 14 or later can use <strong>File → Add to Dock</strong> for quick access. Safari doesn’t let web apps register for the desktop <strong>Open With</strong> menu. In Safari and other browsers without this feature, drag the file into OpenMarkdown or select <strong>Upload files</strong>.</p>
      </Step>
    </main>
  </div>;
}
