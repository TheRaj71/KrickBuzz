import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-medium transition-colors outline-none select-none focus-visible:ring-2 focus-visible:ring-blue-500/60 focus-visible:ring-offset-0 disabled:pointer-events-none disabled:opacity-45 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*="size-"])]:size-4',
  {
    variants: {
      variant: {
        default:
          'bg-neutral-100 text-[#090b0f] hover:bg-white active:bg-neutral-200',
        secondary:
          'border border-white/10 bg-[#171b22] text-neutral-100 hover:bg-[#1e242e] active:bg-[#141820]',
        outline:
          'border border-white/12 bg-transparent text-neutral-200 hover:border-white/20 hover:bg-white/[0.05] hover:text-white',
        ghost:
          'bg-transparent text-neutral-300 hover:bg-white/[0.06] hover:text-white',
        destructive:
          'bg-[#ef4444] text-white hover:bg-[#dc2626] active:bg-[#b91c1c]',
        accent:
          'bg-[#4285f4] text-[#ffffff] font-semibold hover:bg-[#1967d2] active:bg-[#1a73e8]',
      },
      size: {
        sm: 'h-8 rounded-md px-3 text-xs',
        default: 'h-9 px-4 py-2',
        lg: 'h-11 rounded-xl px-5 text-sm font-semibold',
        icon: 'h-9 w-9 p-0',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : 'button';
    return (
      <Comp
        ref={ref}
        data-slot="button"
        className={cn(buttonVariants({ variant, size, className }))}
        {...props}
      />
    );
  }
);
Button.displayName = 'Button';

export { Button, buttonVariants };
