import { cn } from '@/lib/utils';

export interface SkeletonProps extends React.HTMLAttributes<HTMLDivElement> {}

/** Shadcn Skeleton primitive — solid flat pulse tuned for obsidian dark mode (no gradients). */
export function Skeleton({ className, ...props }: SkeletonProps) {
  return (
    <div
      data-slot="skeleton"
      className={cn('animate-pulse rounded-lg bg-white/[0.06]', className)}
      {...props}
    />
  );
}
