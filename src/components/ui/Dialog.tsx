import { Dialog as DialogPrimitive } from 'radix-ui';
import { X } from 'lucide-react';
import { cn } from '../../lib/cn';
import type { ComponentProps, ReactNode } from 'react';

export const Dialog = DialogPrimitive.Root;
export const DialogDescription = DialogPrimitive.Description;

type ContentProps = ComponentProps<typeof DialogPrimitive.Content> & {
  /** Small label above the title. */
  eyebrow?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  closeLabel?: string;
  footer?: ReactNode;
};

/** A centred modal with a header, a scrolling body and an optional footer. Focus is trapped and restored. */
export function DialogContent({ eyebrow, title, description, closeLabel = 'Close', footer, className, children, ...props }: ContentProps) {
  return <DialogPrimitive.Portal>
    <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[2px] data-[state=open]:animate-fade-in"/>
    <DialogPrimitive.Content
      className={cn('fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-2rem)] w-[min(560px,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-xl border border-border bg-surface text-ink shadow-2xl outline-none data-[state=open]:animate-pop-in', className)}
      {...props}>
      <div className="flex items-start justify-between gap-4 px-6 pt-5 pb-4">
        <div className="min-w-0">
          {eyebrow && <p className="mb-1 text-xs font-medium text-muted">{eyebrow}</p>}
          <DialogPrimitive.Title className="text-lg font-semibold tracking-tight">{title}</DialogPrimitive.Title>
          {description
            ? <DialogPrimitive.Description className="mt-1 text-sm text-muted">{description}</DialogPrimitive.Description>
            : <DialogPrimitive.Description className="sr-only">{typeof title === 'string' ? title : ''}</DialogPrimitive.Description>}
        </div>
        <DialogPrimitive.Close className="-mr-2 -mt-1 grid size-8 shrink-0 cursor-pointer place-items-center rounded-md text-muted transition-colors hover:bg-hover hover:text-ink" aria-label={closeLabel}>
          <X className="size-4" aria-hidden="true"/>
        </DialogPrimitive.Close>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-6 text-sm leading-relaxed">{children}</div>
      {footer && <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border bg-bg/60 px-6 py-3.5">{footer}</div>}
    </DialogPrimitive.Content>
  </DialogPrimitive.Portal>;
}

/** A panel that slides in from an edge: the sidebar (left) and the agent panel (right) on small screens. */
export function SheetContent({ side = 'left', className, children, ...props }: ComponentProps<typeof DialogPrimitive.Content> & { side?: 'left' | 'right' }) {
  return <DialogPrimitive.Portal>
    <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/40 data-[state=open]:animate-fade-in"/>
    <DialogPrimitive.Content className={cn('fixed inset-y-0 z-50 flex w-[min(300px,85vw)] flex-col border-border bg-sidebar shadow-2xl outline-none',
      side === 'left' ? 'left-0 border-r data-[state=open]:animate-slide-in' : 'right-0 border-l data-[state=open]:animate-slide-in-right', className)} {...props}>
      {children}
    </DialogPrimitive.Content>
  </DialogPrimitive.Portal>;
}

export const SheetTitle = DialogPrimitive.Title;
export const DialogClose = DialogPrimitive.Close;
