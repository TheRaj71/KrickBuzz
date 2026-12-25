import { useEffect, useState } from 'react';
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

const DEFAULT_FAN_AVATAR = '/avatars/default-fan.jpg';
const DEFAULT_ADMIN_AVATAR = '/avatars/default-admin.jpg';

/**
 * Displays the user's real OAuth (Google/GitHub) or uploaded Neon S3 avatar image.
 * Falls back to bespoke illustrated default portraits (distinct broadcast director
 * portrait for admins, cricket fan portrait for regular fans) — never generic icons.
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

  const isAdmin = role === 'admin';
  const fallbackSrc = isAdmin ? DEFAULT_ADMIN_AVATAR : DEFAULT_FAN_AVATAR;
  const resolvedSrc = avatarUrl && !imgFailed ? avatarUrl : fallbackSrc;

  return (
    <span
      title={name}
      className={cn(
        'relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full border select-none',
        isAdmin
          ? 'border-[#4285f4]/40 bg-[#121a28]'
          : 'border-white/[0.14] bg-[#151a23]',
        SIZE_CLASSES[size],
        className,
      )}
    >
      <img
        src={resolvedSrc}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => {
          if (avatarUrl && !imgFailed) setImgFailed(true);
        }}
        className="h-full w-full object-cover object-top"
      />
    </span>
  );
}
