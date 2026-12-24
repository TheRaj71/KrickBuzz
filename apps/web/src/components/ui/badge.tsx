import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-md border px-2 py-0.5 text-[11px] font-semibold tracking-tight tabular-nums transition-colors',
  {
    variants: {
      variant: {
        default: 'border-transparent bg-neutral-100 text-[#090b0f]',
        secondary: 'border-white/8 bg-[#171b22] text-neutral-300',
        live: 'border-blue-500/30 bg-blue-500/12 text-blue-400',
        four: 'border-blue-500/35 bg-blue-500/15 text-blue-400',
        six: 'border-blue-500/40 bg-[#4285f4] text-[#ffffff]',
        wicket: 'border-red-500/40 bg-[#ef4444] text-white',
        upcoming: 'border-amber-500/30 bg-amber-500/12 text-amber-400',
        outline: 'border-white/14 bg-transparent text-neutral-300',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <span
      data-slot="badge"
      className={cn(badgeVariants({ variant }), className)}
      {...props}
    />
  );
}

export { Badge, badgeVariants };
