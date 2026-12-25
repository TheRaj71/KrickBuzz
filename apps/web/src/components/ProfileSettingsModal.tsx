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
import { UserAvatar } from '@/components/UserAvatar';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';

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
    <div className="space-y-3.5">
      {/* Avatar & Identity — Apple-style Grouped Section */}
      <div className="flex w-full items-center gap-3.5 rounded-2xl border border-white/[0.08] bg-[#161b22] p-4 sm:gap-4">
        <UserAvatar
          name={user.name}
          avatarUrl={user.avatarUrl}
          role={user.role}
          size="lg"
        />
        <div className="min-w-0 flex-1 space-y-2.5">
          <div>
            <p className="truncate text-sm font-semibold text-white">{user.name}</p>
            <p className="truncate text-xs text-zinc-400">{user.email}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={(e) => void handleFileChange(e)}
              className="hidden"
            />
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileRef.current?.click()}
              className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-white/[0.12] bg-[#1f2630] px-3 text-xs font-semibold text-white transition-all duration-150 hover:border-white/[0.22] hover:bg-[#262e3a] active:scale-[0.98] disabled:opacity-50 whitespace-nowrap cursor-pointer"
            >
              <Camera className="h-3.5 w-3.5 shrink-0" />
              {uploading ? 'Uploading...' : 'Change Photo'}
            </button>
            {user.avatarUrl && (
              <button
                type="button"
                disabled={uploading}
                onClick={() => void handleRemovePhoto()}
                className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-zinc-400 transition-all duration-150 hover:bg-white/[0.06] hover:text-[#fca5a5] active:scale-[0.98] disabled:opacity-50 whitespace-nowrap cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5 shrink-0" />
                Remove
              </button>
            )}
          </div>
        </div>
      </div>

      {error && (
        <p
          role="alert"
          className="rounded-xl border border-[#ef4444]/35 bg-[#ef4444]/14 px-3 py-2 text-xs text-[#fca5a5]"
        >
          {error}
        </p>
      )}

      {/* Settings List — Apple-style Grouped Section */}
      <div className="divide-y divide-white/[0.08] overflow-hidden rounded-2xl border border-white/[0.08] bg-[#161b22]">
        <button
          type="button"
          onClick={() => {
            onClose();
            onOpenNotifications();
          }}
          className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors duration-150 hover:bg-white/[0.04] active:bg-white/[0.06] cursor-pointer"
        >
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/[0.10] bg-[#1f2630]">
              <Bell className="h-4 w-4 text-[#4285f4]" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-[13px] font-semibold text-zinc-100">
                Notification Settings
              </p>
              <p className="truncate text-[11px] text-zinc-400">
                New matches, wickets, boundaries, and results
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <span
              className={
                notificationsEnabled
                  ? 'shrink-0 rounded-full border border-[#4285f4]/40 bg-[#4285f4]/18 px-2 py-0.5 text-[11px] font-semibold text-[#8ab4f8] whitespace-nowrap'
                  : 'shrink-0 rounded-full border border-white/[0.12] bg-white/[0.06] px-2 py-0.5 text-[11px] font-semibold text-zinc-300 whitespace-nowrap'
              }
            >
              {notificationsEnabled ? 'On' : 'Off'}
            </span>
            <ChevronRight className="h-4 w-4 shrink-0 text-zinc-500" />
          </div>
        </button>

        {user.role === 'admin' && onOpenAdmin && (
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenAdmin();
            }}
            className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors duration-150 hover:bg-white/[0.04] active:bg-white/[0.06] cursor-pointer"
          >
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#f59e0b]/30 bg-[#f59e0b]/12">
                <ShieldCheck className="h-4 w-4 text-[#f59e0b]" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-[13px] font-semibold text-zinc-100">
                  Admin Centre
                </p>
                <p className="truncate text-[11px] text-zinc-400">
                  Match controls, chat moderation, and roles
                </p>
              </div>
            </div>
            <ChevronRight className="h-4 w-4 shrink-0 text-zinc-500" />
          </button>
        )}
      </div>

      {/* Sign Out — Flat Crimson Action Button */}
      <button
        type="button"
        onClick={() => {
          onClose();
          onLogout();
        }}
        className="flex h-11 w-full items-center justify-center gap-2 rounded-2xl border border-[#ef4444]/30 bg-[#ef4444]/14 text-[13px] font-semibold text-[#fca5a5] transition-all duration-150 hover:border-[#ef4444]/45 hover:bg-[#ef4444]/20 active:scale-[0.98] cursor-pointer"
      >
        <LogOut className="h-4 w-4 shrink-0" />
        Sign Out
      </button>
    </div>
  );
}

export function ProfileSettingsModal({
  open,
  onOpenChange,
  ...rest
}: ProfileSettingsModalProps) {
  const close = () => onOpenChange(false);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="sm:max-w-md">
        <SheetHeader className="pb-1">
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
