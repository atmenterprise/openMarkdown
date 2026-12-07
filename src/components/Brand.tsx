import { cn } from '../lib/cn';

export default function Brand({ href = './', className }: { href?: string; className?: string }) {
  return <a href={href} className={cn('flex min-w-0 items-center gap-2 rounded-md text-[15px] font-semibold tracking-tight text-ink', className)}>
    <img className="size-6 shrink-0" src="./favicon.svg?v=2" alt=""/>
    <span className="truncate">open<span className="font-normal text-muted">Markdown</span></span>
  </a>;
}
