import { useId } from 'react';
import { ChevronRight } from 'lucide-react';
import { cn } from '../lib/cn';
import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

type Props = {
  title: string;
  icon: LucideIcon;
  /** Shown after the title, e.g. how many documents the section holds. */
  count?: number;
  countLabel?: string;
  open: boolean;
  onToggle: () => void;
  /** Small icon buttons on the right of the header; they appear on hover and keyboard focus. */
  actions?: ReactNode;
  children: ReactNode;
};

/**
 * A collapsible block of the sidebar. Its header sticks to the top of the scrolling list, so the
 * section you are in stays named and its actions stay in reach however long the list gets.
 */
export default function SidebarSection({ title, icon: Icon, count, countLabel, open, onToggle, actions, children }: Props) {
  const contentId = useId();
  return <section aria-label={title}>
    <div className="group/header sticky top-0 z-10 flex h-8 items-center gap-0.5 bg-sidebar pr-1.5 pl-2">
      <button type="button" aria-expanded={open} aria-controls={open ? contentId : undefined} onClick={onToggle} title={title}
        className="flex h-7 min-w-0 flex-1 cursor-pointer items-center gap-1.5 rounded-md px-1 text-left text-xs font-medium text-muted outline-none transition-colors hover:text-ink focus-visible:ring-2 focus-visible:ring-ink/20">
        <ChevronRight className={cn('size-3.5 shrink-0 opacity-70 transition-transform', open && 'rotate-90')} aria-hidden="true"/>
        <Icon className="size-3.5 shrink-0" aria-hidden="true"/>
        <span className="truncate">{title}</span>
        {count !== undefined && <span className="shrink-0 font-normal tabular-nums opacity-70" title={countLabel}>
          {count}{countLabel && <span className="sr-only"> {countLabel}</span>}
        </span>}
      </button>
      {actions && <div className="flex shrink-0 items-center opacity-0 transition-opacity group-hover/header:opacity-100 group-focus-within/header:opacity-100 max-md:opacity-100">
        {actions}
      </div>}
    </div>
    {open && <div id={contentId} className="px-2 pb-3">{children}</div>}
  </section>;
}
