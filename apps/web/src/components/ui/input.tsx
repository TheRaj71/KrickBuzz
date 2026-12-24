import * as React from 'react';
import { cn } from '@/lib/utils';

const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, type, ...props }, ref) => (
    <input
      type={type}
      ref={ref}
      data-slot="input"
      className={cn(
        'flex h-10 w-full rounded-xl border border-white/[0.11] bg-[#0d1016] px-3.5 py-2 text-sm text-neutral-100 placeholder:text-neutral-500 outline-none transition-colors file:border-0 file:bg-transparent file:text-sm file:font-medium hover:border-white/20 focus-visible:border-blue-500/70 focus-visible:ring-2 focus-visible:ring-blue-500/25 disabled:cursor-not-allowed disabled:opacity-45',
        className
      )}
      {...props}
    />
  )
);
Input.displayName = 'Input';

export { Input };
