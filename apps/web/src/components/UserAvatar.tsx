import { useEffect, useState } from 'react';
import { ShieldCheck, User } from 'lucide-react';
import type { Role } from '@krikbuzz/shared';
import { cn } from '@/lib/utils';

interface UserAvatarProps {
  name: string;
  avatarUrl?: string | null;
  role?: Role | null;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<UserAvatarProps['size']>, string> = {
  xs: 'h-6 w-6',
  sm: 'h-8 w-8',
  md: 'h-10 w-10',
  lg: 'h-16 w-16',
};

const ICON_CLASSES: Record<NonNullable<UserAvatarProps['size']>, string> = {
  xs: 'h-3.5 w-3.5',
  sm: 'h-4 w-4',
  md: 'h-5 w-5',
  lg: 'h-8 w-8',
};

/**
 * Displays the user's real OAuth (Google/GitHub) or uploaded Neon S3 avatar image.
 * Falls back to crisp default vector avatars (distinct shield mark for admins,
 * clean silhouette for regular fans) instead of plain text initials.
 */
export function UserAvatar({
  name,
  avatarUrl,
  role,
  size = 'sm',
  className,
}: UserAvatarProps) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [avatarUrl]);

  const showImage = Boolean(avatarUrl && !imgFailed);
  const isAdmin = role === 'admin';

  return (
    <span
      title={name}
      className={cn(
        'relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full border select-none',
        isAdmin
          ? 'border-[#4285f4]/35 bg-[#121a28] text-[#8ab4f8]'
          : 'border-white/[0.12] bg-[#181d25] text-zinc-300',
        SIZE_CLASSES[size],
        className,
      )}
    >
      {showImage ? (
        <img
          src={avatarUrl!}
          alt={name}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover"
        />
      ) : isAdmin ? (
        <ShieldCheck className={ICON_CLASSES[size]} strokeWidth={1.8} aria-label={name} />
      ) : (
        <User className={ICON_CLASSES[size]} strokeWidth={1.8} aria-label={name} />
      )}
    </span>
  );
}
