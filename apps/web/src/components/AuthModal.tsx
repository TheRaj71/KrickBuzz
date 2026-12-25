import { useEffect, useState } from 'react';
import type { OAuthProvidersDTO, UserDTO } from '@krikbuzz/shared';
import { api, API_BASE, ApiError } from '@/lib/api';
import { GitHubIcon, GoogleIcon, KrikbuzzLogo } from '@/components/BrandIcons';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { cn } from '@/lib/utils';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: (token: string, user: UserDTO) => void;
}

export function AuthModal({ open, onClose, onSuccess }: AuthModalProps) {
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
      {/* Mode Switch */}
      <div
        role="tablist"
        aria-label="Authentication mode"
        className="grid h-10 w-full grid-cols-2 rounded-xl border border-white/[0.08] bg-[#161b22] p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'login'}
          onClick={() => {
            setMode('login');
            setError(null);
          }}
          className={cn(
            'rounded-lg text-xs font-semibold transition-all duration-150 active:scale-[0.98] cursor-pointer',
            mode === 'login'
              ? 'bg-white text-[#090b0f]'
              : 'text-zinc-400 hover:text-zinc-100',
          )}
        >
          Sign In
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'signup'}
          onClick={() => {
            setMode('signup');
            setError(null);
          }}
          className={cn(
            'rounded-lg text-xs font-semibold transition-all duration-150 active:scale-[0.98] cursor-pointer',
            mode === 'signup'
              ? 'bg-white text-[#090b0f]'
              : 'text-zinc-400 hover:text-zinc-100',
          )}
        >
          Create Account
        </button>
      </div>

      {/* OAuth Buttons */}
      {hasOAuth && (
        <div className="space-y-2.5">
          {providers.google && (
            <a
              href={`${API_BASE}/api/auth/oauth/google`}
              className="flex h-11 w-full items-center justify-center gap-2.5 rounded-xl border border-white/[0.10] bg-[#161b22] text-[13px] font-semibold text-white transition-all duration-150 hover:border-white/[0.20] hover:bg-[#1c222b] active:scale-[0.98]"
            >
              <GoogleIcon className="h-4 w-4 shrink-0" />
              Continue with Google
            </a>
          )}
          {providers.github && (
            <a
              href={`${API_BASE}/api/auth/oauth/github`}
              className="flex h-11 w-full items-center justify-center gap-2.5 rounded-xl border border-white/[0.10] bg-[#161b22] text-[13px] font-semibold text-white transition-all duration-150 hover:border-white/[0.20] hover:bg-[#1c222b] active:scale-[0.98]"
            >
              <GitHubIcon className="h-4 w-4 shrink-0" />
              Continue with GitHub
            </a>
          )}

          <div className="flex items-center gap-3 py-1 text-[11px] font-medium uppercase tracking-wider text-zinc-400">
            <span className="h-px flex-1 bg-white/[0.10]" />
            <span>or email</span>
            <span className="h-px flex-1 bg-white/[0.10]" />
          </div>
        </div>
      )}

      {/* Email Form */}
      <form onSubmit={handleSubmit} className="space-y-3">
        {mode === 'signup' && (
          <div className="space-y-1.5">
            <label className="block text-[11px] font-medium text-zinc-300" htmlFor="auth-name">
              Display name
            </label>
            <input
              id="auth-name"
              type="text"
              required
              autoComplete="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Your name"
              className="h-10 w-full rounded-xl border border-white/[0.10] bg-[#161b22] px-3.5 text-sm sm:text-[13px] text-white placeholder:text-zinc-500 transition-colors focus:border-[#4285f4]/70 focus:bg-[#1a2029] focus:outline-none focus:ring-2 focus:ring-[#4285f4]/20"
            />
          </div>
        )}

        <div className="space-y-1.5">
          <label className="block text-[11px] font-medium text-zinc-300" htmlFor="auth-email">
            Email address
          </label>
          <input
            id="auth-email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="h-10 w-full rounded-xl border border-white/[0.10] bg-[#161b22] px-3.5 text-sm sm:text-[13px] text-white placeholder:text-zinc-500 transition-colors focus:border-[#4285f4]/70 focus:bg-[#1a2029] focus:outline-none focus:ring-2 focus:ring-[#4285f4]/20"
          />
        </div>

        <div className="space-y-1.5">
          <label className="block text-[11px] font-medium text-zinc-300" htmlFor="auth-password">
            Password
          </label>
          <input
            id="auth-password"
            type="password"
            required
            minLength={6}
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Minimum 6 characters"
            className="h-10 w-full rounded-xl border border-white/[0.10] bg-[#161b22] px-3.5 text-sm sm:text-[13px] text-white placeholder:text-zinc-500 transition-colors focus:border-[#4285f4]/70 focus:bg-[#1a2029] focus:outline-none focus:ring-2 focus:ring-[#4285f4]/20"
          />
        </div>

        {error && (
          <p
            role="alert"
            className="rounded-xl border border-[#ef4444]/35 bg-[#ef4444]/14 px-3 py-2 text-xs text-[#fca5a5]"
          >
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={loading}
          className="flex h-11 w-full items-center justify-center rounded-xl bg-[#4285f4] text-[13px] font-semibold text-white transition-all duration-150 hover:bg-[#5291f6] active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
        >
          {loading
            ? 'Please wait...'
            : mode === 'login'
              ? 'Sign In'
              : 'Create Fan Account'}
        </button>
      </form>
    </div>
  );

  return (
    <Sheet open={open} onOpenChange={(next) => !next && onClose()}>
      <SheetContent side="bottom" className="sm:max-w-md">
        <SheetHeader className="pb-1">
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
