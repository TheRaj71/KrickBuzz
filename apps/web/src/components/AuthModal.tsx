import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { OAuthProvidersDTO, UserDTO } from '@krikbuzz/shared';
import { api, API_BASE, ApiError } from '../lib/api';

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

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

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

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-sm p-3"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="glass-strong w-full max-w-sm rounded-3xl p-5 animate-ball-pop">
        <div className="flex items-center justify-between">
          <h2 id="auth-modal-title" className="font-display text-lg font-bold text-white">
            {mode === 'login' ? 'Welcome Back' : 'Join Krikbuzz Live'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign in dialog"
            className="glass-pill flex h-8 w-8 items-center justify-center rounded-full text-slate-300 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 grid grid-cols-2 rounded-2xl bg-black/30 p-1 border border-white/10">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError(null);
            }}
            className={`rounded-xl py-1.5 text-xs font-semibold transition cursor-pointer ${
              mode === 'login' ? 'bg-white/15 text-white' : 'text-slate-400'
            }`}
          >
            Log In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('signup');
              setError(null);
            }}
            className={`rounded-xl py-1.5 text-xs font-semibold transition cursor-pointer ${
              mode === 'signup' ? 'bg-white/15 text-white' : 'text-slate-400'
            }`}
          >
            Sign Up
          </button>
        </div>

        {hasOAuth && (
          <div className="mt-4 space-y-2">
            {providers.google && (
              <a
                href={`${API_BASE}/api/auth/oauth/google`}
                className="flex w-full items-center justify-center gap-2 rounded-2xl border border-white/15 bg-white/10 py-2.5 text-xs font-semibold text-white transition hover:bg-white/15"
              >
                Continue with Google
              </a>
            )}
            {providers.github && (
              <a
                href={`${API_BASE}/api/auth/oauth/github`}
                className="flex w-full items-center justify-center gap-2 rounded-2xl border border-white/15 bg-white/10 py-2.5 text-xs font-semibold text-white transition hover:bg-white/15"
              >
                Continue with GitHub
              </a>
            )}
            <div className="flex items-center gap-2 py-1 text-[10px] uppercase tracking-wider text-slate-400">
              <span className="h-px flex-1 bg-white/10" />
              or email
              <span className="h-px flex-1 bg-white/10" />
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-3 space-y-2.5">
          {mode === 'signup' && (
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Display name"
              className="w-full rounded-2xl border border-white/15 bg-black/30 px-3.5 py-2.5 text-xs text-white placeholder:text-slate-400 focus:border-emerald-400/60 focus:outline-none"
            />
          )}
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Email address"
            className="w-full rounded-2xl border border-white/15 bg-black/30 px-3.5 py-2.5 text-xs text-white placeholder:text-slate-400 focus:border-emerald-400/60 focus:outline-none"
          />
          <input
            type="password"
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Password (min 6 chars)"
            className="w-full rounded-2xl border border-white/15 bg-black/30 px-3.5 py-2.5 text-xs text-white placeholder:text-slate-400 focus:border-emerald-400/60 focus:outline-none"
          />

          {error && (
            <p role="alert" className="rounded-xl border border-rose-400/35 bg-rose-500/15 px-3 py-2 text-xs text-rose-100">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="glass-btn w-full rounded-2xl py-2.5 text-xs font-bold transition disabled:opacity-50 cursor-pointer"
          >
            {loading ? 'Please wait…' : mode === 'login' ? 'Log In' : 'Create Fan Account'}
          </button>
        </form>
      </div>
    </div>
  );
}
