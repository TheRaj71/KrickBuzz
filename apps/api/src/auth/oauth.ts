import crypto from 'node:crypto';
import { Google, GitHub, generateState, generateCodeVerifier } from 'arctic';
import type { OAuthProvidersDTO, UserDTO } from '@krikbuzz/shared';
import { env } from '../env.js';
import { redis } from '../redis/client.js';

export type OAuthProvider = 'google' | 'github';

const OAUTH_STATE_TTL_SEC = 300;
const EXCHANGE_CODE_TTL_SEC = 60;

export function getEnabledProviders(): OAuthProvidersDTO {
  return {
    google: Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET),
    github: Boolean(env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET),
  };
}

function getGoogleClient(): Google | null {
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) return null;
  const callback = `${env.OAUTH_REDIRECT_BASE_URL}/api/auth/oauth/google/callback`;
  return new Google(env.GOOGLE_CLIENT_ID, env.GOOGLE_CLIENT_SECRET, callback);
}

function getGitHubClient(): GitHub | null {
  if (!env.GITHUB_CLIENT_ID || !env.GITHUB_CLIENT_SECRET) return null;
  const callback = `${env.OAUTH_REDIRECT_BASE_URL}/api/auth/oauth/github/callback`;
  return new GitHub(env.GITHUB_CLIENT_ID, env.GITHUB_CLIENT_SECRET, callback);
}

export async function startOAuthFlow(provider: OAuthProvider): Promise<string | null> {
  const state = generateState();

  if (provider === 'google') {
    const client = getGoogleClient();
    if (!client) return null;
    const codeVerifier = generateCodeVerifier();
    await redis.set(
      `oauth:state:${provider}:${state}`,
      JSON.stringify({ codeVerifier }),
      'EX',
      OAUTH_STATE_TTL_SEC,
    );
    const url = client.createAuthorizationURL(state, codeVerifier, ['openid', 'email', 'profile']);
    return url.toString();
  }

  const client = getGitHubClient();
  if (!client) return null;
  await redis.set(
    `oauth:state:${provider}:${state}`,
    JSON.stringify({ codeVerifier: null }),
    'EX',
    OAUTH_STATE_TTL_SEC,
  );
  const url = client.createAuthorizationURL(state, ['read:user', 'user:email']);
  return url.toString();
}

export interface OAuthProfile {
  provider: OAuthProvider;
  providerUserId: string;
  email: string;
  emailVerified: boolean;
  name: string;
  avatarUrl: string | null;
}

export async function finishOAuthFlow(
  provider: OAuthProvider,
  code: string,
  state: string,
): Promise<OAuthProfile> {
  // Atomically consume state to prevent replay/CSRF
  const rawState = await redis.getdel(`oauth:state:${provider}:${state}`);
  if (!rawState) {
    throw new Error('Invalid or expired OAuth state');
  }
  const parsed = JSON.parse(rawState) as { codeVerifier: string | null };

  if (provider === 'google') {
    const client = getGoogleClient();
    if (!client || !parsed.codeVerifier) throw new Error('Google OAuth is not configured');

    const tokens = await client.validateAuthorizationCode(code, parsed.codeVerifier);
    const accessToken = tokens.accessToken();
    const res = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!res.ok) throw new Error('Failed to fetch Google user profile');

    const data = (await res.json()) as {
      sub: string;
      email?: string;
      email_verified?: boolean;
      name?: string;
      picture?: string;
    };
    if (!data.sub || !data.email) {
      throw new Error('Google profile did not include an email address');
    }

    return {
      provider: 'google',
      providerUserId: data.sub,
      email: data.email.trim().toLowerCase(),
      emailVerified: Boolean(data.email_verified),
      name: (data.name || data.email.split('@')[0] || 'Fan').trim(),
      avatarUrl: data.picture ?? null,
    };
  }

  const client = getGitHubClient();
  if (!client) throw new Error('GitHub OAuth is not configured');

  const tokens = await client.validateAuthorizationCode(code);
  const accessToken = tokens.accessToken();
  const headers = {
    Authorization: `Bearer ${accessToken}`,
    Accept: 'application/vnd.github+json',
    'User-Agent': 'Krikbuzz-Live',
  };

  const [userRes, emailsRes] = await Promise.all([
    fetch('https://api.github.com/user', { headers }),
    fetch('https://api.github.com/user/emails', { headers }),
  ]);

  if (!userRes.ok) throw new Error('Failed to fetch GitHub user profile');
  const userData = (await userRes.json()) as {
    id: number;
    login: string;
    name?: string | null;
    email?: string | null;
    avatar_url?: string | null;
  };

  let email = userData.email ?? null;
  let emailVerified = false;
  if (emailsRes.ok) {
    const emails = (await emailsRes.json()) as Array<{
      email: string;
      primary: boolean;
      verified: boolean;
    }>;
    const primary = emails.find((e) => e.primary && e.verified) ?? emails.find((e) => e.verified);
    if (primary) {
      email = primary.email;
      emailVerified = primary.verified;
    }
  }

  if (!email) {
    throw new Error('GitHub account does not expose a verified email address');
  }

  return {
    provider: 'github',
    providerUserId: String(userData.id),
    email: email.trim().toLowerCase(),
    emailVerified,
    name: (userData.name || userData.login || 'Fan').trim(),
    avatarUrl: userData.avatar_url ?? null,
  };
}

/**
 * Stores a 60s single-use opaque code so JWT never appears in redirect URLs.
 */
export async function createOneTimeExchangeCode(token: string, user: UserDTO): Promise<string> {
  const code = crypto.randomBytes(24).toString('base64url');
  await redis.set(
    `oauth:exchange:${code}`,
    JSON.stringify({ token, user }),
    'EX',
    EXCHANGE_CODE_TTL_SEC,
  );
  return code;
}

export async function consumeOneTimeExchangeCode(
  code: string,
): Promise<{ token: string; user: UserDTO } | null> {
  const raw = await redis.getdel(`oauth:exchange:${code}`);
  if (!raw) return null;
  return JSON.parse(raw) as { token: string; user: UserDTO };
}
