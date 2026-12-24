import { useEffect, useState } from 'react';
import type { OAuthProvidersDTO, UserDTO } from '@krikbuzz/shared';
import { api, API_BASE, ApiError } from '@/lib/api';
import { GitHubIcon, GoogleIcon, KrikbuzzLogo } from '@/components/BrandIcons';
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
import { useIsDesktop } from '@/lib/useMediaQuery';
import { cn } from '@/lib/utils';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: (token: string, user: UserDTO) => void;
}

export function AuthModal({ open, onClose, onSuccess }: AuthModalProps) {
  const isDesktop = useIsDesktop();
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [providers, setProviders] = useState<OAuthProvidersDTO>({ google: false, github: false });

  useEffect(() => {
    if (!open) return;
    api
      .oauthProviders()
      .then(setProviders)
      .catch(() => {});
  }, [open]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res =
        mode === 'login'
          ? await api.login(email, password)
          : await api.signup(email, password, name);
      onSuccess(res.token, res.user);
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  const hasOAuth = providers.google || providers.github;

  const formBody = (
    <div className="space-y-4">
      {/* Mode Switch — Nested Liquid Glass */}
      <GlassSurface
        width="100%"
        height={42}
        borderRadius={16}
        cutout
        tint="#18202c"
        tintOpacity={0.2}
        frost={6}
        refraction={0.85}
        depth={12}
        shine={1.2}
        shadow={0.2}
        interactive={false}
        followPointer
        intro={false}
        adaptive={false}
        className="w-full"
      >
        <div className="grid h-full w-full grid-cols-2 p-1">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError(null);
            }}
            className={cn(
              'rounded-xl text-xs font-semibold transition-colors cursor-pointer',
              mode === 'login' ? 'bg-white text-[#090b0f]' : 'text-zinc-300 hover:text-white',
            )}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('signup');
              setError(null);
            }}
            className={cn(
              'rounded-xl text-xs font-semibold transition-colors cursor-pointer',
              mode === 'signup' ? 'bg-white text-[#090b0f]' : 'text-zinc-300 hover:text-white',
            )}
          >
            Create Account
          </button>
        </div>
      </GlassSurface>

      {/* OAuth Buttons — Nested Liquid Glass */}
      {hasOAuth && (
        <div className="space-y-2.5">
          {providers.google && (
            <GlassSurface
              width="100%"
              height={42}
              borderRadius={15}
              cutout
              tint="#ffffff"
              tintOpacity={0.1}
              frost={6}
              refraction={0.95}
              depth={14}
              dispersion={0.18}
              shine={1.3}
              shadow={0.25}
              elasticity={1}
              interactive
              followPointer
              intro={false}
              adaptive={false}
              className="w-full"
            >
              <a
                href={`${API_BASE}/api/auth/oauth/google`}
                className="flex h-full w-full items-center justify-center gap-2.5 text-xs font-semibold text-white"
              >
                <GoogleIcon className="h-4 w-4 shrink-0" />
                Continue with Google
              </a>
            </GlassSurface>
          )}
          {providers.github && (
            <GlassSurface
              width="100%"
              height={42}
              borderRadius={15}
              cutout
              tint="#ffffff"
              tintOpacity={0.1}
              frost={6}
              refraction={0.95}
              depth={14}
              dispersion={0.18}
              shine={1.3}
              shadow={0.25}
              elasticity={1}
              interactive
              followPointer
              intro={false}
              adaptive={false}
              className="w-full"
            >
              <a
                href={`${API_BASE}/api/auth/oauth/github`}
                className="flex h-full w-full items-center justify-center gap-2.5 text-xs font-semibold text-white"
              >
                <GitHubIcon className="h-4 w-4 shrink-0" />
                Continue with GitHub
              </a>
            </GlassSurface>
          )}

          <div className="flex items-center gap-3 py-1 text-[10px] font-medium uppercase tracking-widest text-zinc-400">
            <span className="h-px flex-1 bg-white/[0.12]" />
            <span>or email</span>
            <span className="h-px flex-1 bg-white/[0.12]" />
          </div>
        </div>
      )}

      {/* Email Form — Nested Liquid Glass Inputs */}
      <form onSubmit={handleSubmit} className="space-y-3">
        {mode === 'signup' && (
          <div className="space-y-1">
            <label className="block text-[11px] font-medium text-zinc-300" htmlFor="auth-name">
              Display name
            </label>
            <GlassSurface
              width="100%"
              height={40}
              borderRadius={14}
              cutout
              tint="#18202c"
              tintOpacity={0.2}
              frost={6}
              refraction={0.75}
              depth={12}
              shine={1.15}
              shadow={0.15}
              interactive={false}
              followPointer
              intro={false}
              adaptive={false}
              className="w-full"
            >
              <input
                id="auth-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your name"
                className="h-full w-full bg-transparent px-3.5 text-xs text-white placeholder:text-zinc-400 focus:outline-none"
              />
            </GlassSurface>
          </div>
        )}

        <div className="space-y-1">
          <label className="block text-[11px] font-medium text-zinc-300" htmlFor="auth-email">
            Email address
          </label>
          <GlassSurface
            width="100%"
            height={40}
            borderRadius={14}
            cutout
            tint="#18202c"
            tintOpacity={0.2}
            frost={6}
            refraction={0.75}
            depth={12}
            shine={1.15}
            shadow={0.15}
            interactive={false}
            followPointer
            intro={false}
            adaptive={false}
            className="w-full"
          >
            <input
              id="auth-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="h-full w-full bg-transparent px-3.5 text-xs text-white placeholder:text-zinc-400 focus:outline-none"
            />
          </GlassSurface>
        </div>

        <div className="space-y-1">
          <label className="block text-[11px] font-medium text-zinc-300" htmlFor="auth-password">
            Password
          </label>
          <GlassSurface
            width="100%"
            height={40}
            borderRadius={14}
            cutout
            tint="#18202c"
            tintOpacity={0.2}
            frost={6}
            refraction={0.75}
            depth={12}
            shine={1.15}
            shadow={0.15}
            interactive={false}
            followPointer
            intro={false}
            adaptive={false}
            className="w-full"
          >
            <input
              id="auth-password"
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 6 characters"
              className="h-full w-full bg-transparent px-3.5 text-xs text-white placeholder:text-zinc-400 focus:outline-none"
            />
          </GlassSurface>
        </div>

        {error && (
          <p
            role="alert"
            className="rounded-xl border border-[#ef4444]/35 bg-[#ef4444]/15 px-3 py-2 text-xs text-[#fca5a5]"
          >
            {error}
          </p>
        )}

        <GlassSurface
          width="100%"
          height={44}
          borderRadius={16}
          cutout
          tint="#4285f4"
          tintOpacity={0.38}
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
            type="submit"
            disabled={loading}
            className="flex h-full w-full items-center justify-center text-xs font-semibold text-white disabled:opacity-50 cursor-pointer"
          >
            {loading
              ? 'Please wait...'
              : mode === 'login'
                ? 'Sign In'
                : 'Create Fan Account'}
          </button>
        </GlassSurface>
      </form>
    </div>
  );

  if (!isDesktop) {
    return (
      <Sheet open={open} onOpenChange={(next) => !next && onClose()}>
        <SheetContent side="bottom">
          <SheetHeader className="text-left pb-3">
            <div className="flex items-center gap-2.5">
              <KrikbuzzLogo size={24} />
              <SheetTitle className="text-base font-semibold tracking-tight text-white">
                {mode === 'login' ? 'Sign In' : 'Join Krikbuzz Live'}
              </SheetTitle>
            </div>
            <SheetDescription className="text-xs text-zinc-400">
              Predict over runs, climb the live leaderboard, and join fan chat.
            </SheetDescription>
          </SheetHeader>
          {formBody}
        </SheetContent>
      </Sheet>
    );
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-w-sm">
        <DialogHeader className="text-left pb-2">
          <div className="flex items-center gap-2.5">
            <KrikbuzzLogo size={26} />
            <DialogTitle className="text-lg font-semibold tracking-tight text-white">
              {mode === 'login' ? 'Welcome Back' : 'Join Krikbuzz Live'}
            </DialogTitle>
          </div>
          <DialogDescription className="text-xs text-zinc-400">
            Predict over runs, climb the live leaderboard, and join fan chat.
          </DialogDescription>
        </DialogHeader>
        {formBody}
      </DialogContent>
    </Dialog>
  );
}
