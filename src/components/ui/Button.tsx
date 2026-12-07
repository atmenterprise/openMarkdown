import { Slot } from 'radix-ui';
import { cva } from 'class-variance-authority';
import { cn } from '../../lib/cn';
import type { VariantProps } from 'class-variance-authority';
import type { ComponentProps } from 'react';

const buttonVariants = cva(
  'inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-md font-medium transition-colors disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        primary: 'bg-primary text-primary-ink shadow-sm hover:bg-primary/85',
        accent: 'bg-accent text-zinc-900 shadow-sm hover:bg-accent/85',
        outline: 'border border-border bg-surface text-ink shadow-xs hover:bg-hover',
        ghost: 'text-ink hover:bg-hover',
        subtle: 'text-muted hover:bg-hover hover:text-ink',
        nav: 'w-full justify-start gap-2.5 px-2 font-normal text-muted hover:bg-hover hover:text-ink',
      },
      size: {
        sm: 'h-8 px-3 text-[13px] [&_svg]:size-4',
        md: 'h-9 px-4 text-sm [&_svg]:size-4',
        nav: 'h-8 text-[13px] [&_svg]:size-4',
        icon: 'size-8 [&_svg]:size-4',
        'icon-sm': 'size-6 rounded [&_svg]:size-3.5',
      },
    },
    defaultVariants: { variant: 'outline', size: 'sm' },
  },
);

type ButtonProps = ComponentProps<'button'> & VariantProps<typeof buttonVariants> & {
  /** Render the single child (e.g. an `<a>`) with button styling instead of a `<button>`. */
  asChild?: boolean;
};

export default function Button({ className, variant, size, asChild, type, ...props }: ButtonProps) {
  const Component = asChild ? Slot.Root : 'button';
  return <Component type={asChild ? undefined : type ?? 'button'} className={cn(buttonVariants({ variant, size }), className)} {...props}/>;
}
