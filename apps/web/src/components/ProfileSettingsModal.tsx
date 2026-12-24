import { useRef, useState, type ChangeEvent } from 'react';
import {
  Bell,
  Camera,
  ChevronRight,
  LogOut,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import type { UserDTO } from '@krikbuzz/shared';
import { api, ApiError } from '@/lib/api';
import { useIsDesktop } from '@/lib/useMediaQuery';
import { UserAvatar } from '@/components/UserAvatar';
import GlassSurface from '@/components/GlassSurface';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';

interface ProfileSettingsModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  user: UserDTO | null;
  token: string | null;
  notificationsEnabled: boolean;
  onUserUpdated: (user: UserDTO) => void;
  onOpenNotifications: () => void;
  onOpenAdmin?: () => void;
  onLogout: () => void;
  onToast: (msg: string) => void;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });
}

function ProfileBody({
  user,
  token,
  notificationsEnabled,
  onUserUpdated,
  onOpenNotifications,
  onOpenAdmin,
  onLogout,
  onToast,
  onClose,
}: Omit<ProfileSettingsModalProps, 'open' | 'onOpenChange'> & { onClose: () => void }) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!user) return null;

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !token) return;

    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setError('Please pick a PNG, JPEG, or WebP image.');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setError('Image must be under 2 MB.');
      return;
    }

    setUploading(true);
    setError(null);
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const res = await api.uploadAvatar(token, dataUrl);
      onUserUpdated(res.user);
      onToast('Profile photo updated');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to upload photo.');
    } finally {
      setUploading(false);
    }
  };

  const handleRemovePhoto = async () => {
    if (!token) return;
    setUploading(true);
    setError(null);
    try {
      const res = await api.removeAvatar(token);
      onUserUpdated(res.user);
      onToast('Profile photo removed');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to remove photo.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Avatar & Identity — Nested Liquid Glass */}
      <GlassSurface
        width="100%"
        height="auto"
        borderRadius={18}
        cutout
        tint="#18202c"
        tintOpacity={0.18}
        frost={6}
        refraction={0.85}
        depth={16}
        dispersion={0.18}
        shine={1.25}
        shadow={0.25}
        interactive={false}
        followPointer
        intro={false}
        adaptive={false}
        className="w-full"
      >
        <div className="flex w-full items-center gap-4 p-4">
          <UserAvatar name={user.name} avatarUrl={user.avatarUrl} size="lg" />
          <div className="min-w-0 flex-1 space-y-2.5">
            <div>
              <p className="truncate text-sm font-semibold text-white">{user.name}</p>
              <p className="truncate text-xs text-zinc-300/80">{user.email}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => void handleFileChange(e)}
                className="hidden"
              />
              <GlassSurface
                width="auto"
                height={34}
                borderRadius={17}
                cutout
                tint="#ffffff"
                tintOpacity={0.12}
                frost={4}
                refraction={0.95}
                depth={12}
                shine={1.3}
                shadow={0.2}
                elasticity={1}
                interactive
                followPointer
                intro={false}
                adaptive={false}
              >
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => fileRef.current?.click()}
                  className="inline-flex h-full items-center gap-1.5 px-3.5 text-xs font-semibold text-white cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  <Camera className="h-3.5 w-3.5" />
                  {uploading ? 'Uploading...' : 'Change Photo'}
                </button>
              </GlassSurface>
              {user.avatarUrl && (
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={uploading}
                  onClick={() => void handleRemovePhoto()}
                  className="text-zinc-300 hover:text-[#fca5a5] hover:bg-white/[0.08]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Remove
                </Button>
              )}
            </div>
          </div>
        </div>
      </GlassSurface>

      {error && (
        <p className="rounded-lg border border-[#ef4444]/30 bg-[#ef4444]/15 px-3 py-2 text-xs text-[#fca5a5]">
          {error}
        </p>
      )}

      {/* Settings List — Nested Liquid Glass */}
      <GlassSurface
        width="100%"
        height="auto"
        borderRadius={18}
        cutout
        tint="#18202c"
        tintOpacity={0.18}
        frost={6}
        refraction={0.85}
        depth={16}
        dispersion={0.18}
        shine={1.25}
        shadow={0.25}
        interactive={false}
        followPointer
        intro={false}
        adaptive={false}
        className="w-full"
      >
        <div className="w-full divide-y divide-white/[0.08] overflow-hidden rounded-[18px]">
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenNotifications();
            }}
            className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-white/[0.06] transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/[0.14] bg-white/[0.08]">
                <Bell className="h-4 w-4 text-[#4285f4]" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-zinc-100">Notification Settings</p>
                <p className="text-[11px] text-zinc-400">
                  New matches, wickets, boundaries, and results
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span
                className={
                  notificationsEnabled
                    ? 'rounded-full bg-[#4285f4]/22 border border-[#4285f4]/45 px-2 py-0.5 text-[10px] font-semibold text-[#8ab4f8]'
                    : 'rounded-full bg-white/[0.08] border border-white/[0.14] px-2 py-0.5 text-[10px] font-semibold text-zinc-300'
                }
              >
                {notificationsEnabled ? 'On' : 'Off'}
              </span>
              <ChevronRight className="h-4 w-4 text-zinc-400" />
            </div>
          </button>

          {user.role === 'admin' && onOpenAdmin && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenAdmin();
              }}
              className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-white/[0.06] transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#f59e0b]/30 bg-[#f59e0b]/15">
                  <ShieldCheck className="h-4 w-4 text-[#f59e0b]" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-zinc-100">Admin Centre</p>
                  <p className="text-[11px] text-zinc-400">
                    Match controls, chat moderation, and roles
                  </p>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 text-zinc-400" />
            </button>
          )}
        </div>
      </GlassSurface>

      {/* Sign Out — Red Liquid Glass Button */}
      <GlassSurface
        width="100%"
        height={44}
        borderRadius={16}
        cutout
        tint="#ef4444"
        tintOpacity={0.34}
        frost={6}
        refraction={1}
        depth={16}
        dispersion={0.22}
        shine={1.35}
        shadow={0.35}
        elasticity={1}
        interactive
        followPointer
        intro={false}
        adaptive={false}
        className="w-full"
      >
        <button
          type="button"
          onClick={() => {
            onClose();
            onLogout();
          }}
          className="flex h-full w-full items-center justify-center gap-2 text-xs font-semibold text-white cursor-pointer"
        >
          <LogOut className="h-4 w-4" />
          Sign Out
        </button>
      </GlassSurface>
    </div>
  );
}

export function ProfileSettingsModal({
  open,
  onOpenChange,
  ...rest
}: ProfileSettingsModalProps) {
  const isDesktop = useIsDesktop();
  const close = () => onOpenChange(false);

  if (isDesktop) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Profile &amp; Settings</DialogTitle>
            <DialogDescription>
              Manage your avatar photo and match alert preferences.
            </DialogDescription>
          </DialogHeader>
          <ProfileBody {...rest} onClose={close} />
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom">
        <SheetHeader className="text-left pb-3">
          <SheetTitle>Profile &amp; Settings</SheetTitle>
          <SheetDescription>
            Manage your avatar photo and match alert preferences.
          </SheetDescription>
        </SheetHeader>
        <ProfileBody {...rest} onClose={close} />
      </SheetContent>
    </Sheet>
  );
}
