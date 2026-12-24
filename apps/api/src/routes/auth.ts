import type { FastifyInstance } from 'fastify';
import { loginSchema, oauthExchangeSchema, signupSchema } from '@krikbuzz/shared';
import { pool } from '../db/pool.js';
import { getUserByEmail, mapUserRow, type DbUserRow } from '../db/queries.js';
import { dummyPasswordVerify, hashPassword, verifyPassword } from '../auth/password.js';
import { requireAuth, signAuthToken } from '../auth/jwt.js';
import {
  consumeOneTimeExchangeCode,
  createOneTimeExchangeCode,
  finishOAuthFlow,
  getEnabledProviders,
  startOAuthFlow,
  type OAuthProvider,
} from '../auth/oauth.js';
import { env } from '../env.js';
import {
  deleteAvatarObject,
  isStorageConfigured,
  resolveUserDTO,
  uploadAvatarObject,
} from '../lib/storage.js';

const AVATAR_DATA_URL_RE = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/;
const MAX_AVATAR_BYTES = 2 * 1024 * 1024; // 2 MB

export async function authRoutes(app: FastifyInstance): Promise<void> {
  app.post('/api/auth/signup', async (req, reply) => {
    const parsed = signupSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: 'Invalid signup input',
        details: parsed.error.flatten().fieldErrors,
      });
    }

    const { email, password, name } = parsed.data;
    const passwordHash = await hashPassword(password);

    try {
      // Server strictly forces role = 'fan' regardless of any extra fields in body
      const res = await pool.query<DbUserRow>(
        `INSERT INTO users (email, name, password_hash, role)
         VALUES ($1, $2, $3, 'fan')
         RETURNING *`,
        [email, name, passwordHash],
      );
      const user = mapUserRow(res.rows[0]!);
      const token = await signAuthToken({
        sub: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
      });
      return reply.code(201).send({ token, user });
    } catch (err: unknown) {
      if ((err as { code?: string }).code === '23505') {
        return reply.code(409).send({ error: 'Email already registered' });
      }
      throw err;
    }
  });

  app.post('/api/auth/login', async (req, reply) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: 'Invalid login input',
        details: parsed.error.flatten().fieldErrors,
      });
    }

    const { email, password } = parsed.data;
    const row = await getUserByEmail(email);

    if (!row) {
      await dummyPasswordVerify(password);
      return reply.code(401).send({ error: 'Invalid email or password' });
    }

    if (!row.password_hash) {
      return reply.code(401).send({
        error: 'This account uses OAuth sign-in. Please continue with Google or GitHub.',
      });
    }

    const valid = await verifyPassword(password, row.password_hash);
    if (!valid) {
      return reply.code(401).send({ error: 'Invalid email or password' });
    }

    const user = await resolveUserDTO(mapUserRow(row));
    const token = await signAuthToken({
      sub: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
    });
    return reply.code(200).send({ token, user });
  });

  app.get('/api/auth/me', { preHandler: [requireAuth] }, async (req, reply) => {
    const res = await pool.query<DbUserRow>('SELECT * FROM users WHERE id = $1', [
      req.authUser!.sub,
    ]);
    const row = res.rows[0];
    if (!row) {
      return reply.code(401).send({ error: 'User not found' });
    }
    const user = await resolveUserDTO(mapUserRow(row));
    return { user };
  });

  app.post<{ Body: { dataUrl?: string } }>(
    '/api/auth/avatar',
    { preHandler: [requireAuth] },
    async (req, reply) => {
      if (!isStorageConfigured()) {
        return reply.code(503).send({ error: 'Avatar storage is not configured on this server.' });
      }
      const dataUrl = typeof req.body?.dataUrl === 'string' ? req.body.dataUrl.trim() : '';
      const match = dataUrl.match(AVATAR_DATA_URL_RE);
      if (!match || !match[1] || !match[2]) {
        return reply.code(400).send({
          error: 'Please upload a valid PNG, JPEG, or WebP image.',
        });
      }
      const contentType = match[1] as 'image/png' | 'image/jpeg' | 'image/webp';
      const body = Buffer.from(match[2], 'base64');
      if (body.length === 0 || body.length > MAX_AVATAR_BYTES) {
        return reply.code(400).send({
          error: 'Avatar image must be under 2 MB.',
        });
      }

      const existing = await pool.query<DbUserRow>('SELECT * FROM users WHERE id = $1', [
        req.authUser!.sub,
      ]);
      const current = existing.rows[0];
      if (!current) {
        return reply.code(401).send({ error: 'User not found' });
      }

      const oldKey = current.avatar_url;
      const newKey = await uploadAvatarObject({
        userId: current.id,
        body,
        contentType,
      });

      const updated = await pool.query<DbUserRow>(
        'UPDATE users SET avatar_url = $2 WHERE id = $1 RETURNING *',
        [current.id, newKey],
      );
      if (oldKey && oldKey !== newKey && !/^https?:\/\//i.test(oldKey)) {
        void deleteAvatarObject(oldKey);
      }

      const user = await resolveUserDTO(mapUserRow(updated.rows[0]!));
      return reply.code(200).send({ user });
    },
  );

  app.delete('/api/auth/avatar', { preHandler: [requireAuth] }, async (req, reply) => {
    const existing = await pool.query<DbUserRow>('SELECT * FROM users WHERE id = $1', [
      req.authUser!.sub,
    ]);
    const current = existing.rows[0];
    if (!current) {
      return reply.code(401).send({ error: 'User not found' });
    }
    const oldKey = current.avatar_url;
    const updated = await pool.query<DbUserRow>(
      'UPDATE users SET avatar_url = NULL WHERE id = $1 RETURNING *',
      [current.id],
    );
    if (oldKey && !/^https?:\/\//i.test(oldKey)) {
      void deleteAvatarObject(oldKey);
    }
    return reply.code(200).send({ user: mapUserRow(updated.rows[0]!) });
  });

  app.get('/api/auth/providers', async () => {
    return getEnabledProviders();
  });

  app.get<{ Params: { provider: string } }>('/api/auth/oauth/:provider', async (req, reply) => {
    const provider = req.params.provider;
    if (provider !== 'google' && provider !== 'github') {
      return reply.code(404).send({ error: 'Unsupported OAuth provider' });
    }
    const redirectUrl = await startOAuthFlow(provider as OAuthProvider);
    if (!redirectUrl) {
      return reply.code(501).send({ error: `${provider} OAuth is not configured on this server` });
    }
    return reply.redirect(redirectUrl);
  });

  app.get<{
    Params: { provider: string };
    Querystring: { code?: string; state?: string; error?: string };
  }>('/api/auth/oauth/:provider/callback', async (req, reply) => {
    const provider = req.params.provider;
    if (provider !== 'google' && provider !== 'github') {
      return reply.redirect(`${env.FRONTEND_URL}/?authError=unsupported_provider`);
    }

    if (req.query.error || !req.query.code || !req.query.state) {
      return reply.redirect(`${env.FRONTEND_URL}/?authError=oauth_cancelled`);
    }

    try {
      const profile = await finishOAuthFlow(
        provider as OAuthProvider,
        req.query.code,
        req.query.state,
      );

      if (!profile.emailVerified) {
        return reply.redirect(`${env.FRONTEND_URL}/?authError=email_not_verified`);
      }

      const client = await pool.connect();
      let dbUser: DbUserRow;
      try {
        await client.query('BEGIN');
        // 1. Check existing oauth_accounts link
        const existingLink = await client.query<DbUserRow>(
          `SELECT u.* FROM oauth_accounts oa
           JOIN users u ON u.id = oa.user_id
           WHERE oa.provider = $1 AND oa.provider_user_id = $2`,
          [profile.provider, profile.providerUserId],
        );

        if (existingLink.rows[0]) {
          dbUser = existingLink.rows[0];
          // Refresh external OAuth avatar if none or not a custom uploaded S3 avatar
          if (
            profile.avatarUrl &&
            (!dbUser.avatar_url || /^https?:\/\//i.test(dbUser.avatar_url)) &&
            dbUser.avatar_url !== profile.avatarUrl
          ) {
            const refreshed = await client.query<DbUserRow>(
              'UPDATE users SET avatar_url = $2 WHERE id = $1 RETURNING *',
              [dbUser.id, profile.avatarUrl],
            );
            dbUser = refreshed.rows[0] ?? dbUser;
          }
        } else {
          // 2. Link by verified email or create new 'fan' account
          const existingEmail = await client.query<DbUserRow>(
            'SELECT * FROM users WHERE email = $1',
            [profile.email],
          );
          if (existingEmail.rows[0]) {
            dbUser = existingEmail.rows[0];
            if (!dbUser.avatar_url && profile.avatarUrl) {
              const refreshed = await client.query<DbUserRow>(
                'UPDATE users SET avatar_url = $2 WHERE id = $1 RETURNING *',
                [dbUser.id, profile.avatarUrl],
              );
              dbUser = refreshed.rows[0] ?? dbUser;
            }
          } else {
            const inserted = await client.query<DbUserRow>(
              `INSERT INTO users (email, name, password_hash, avatar_url, role)
               VALUES ($1, $2, NULL, $3, 'fan')
               RETURNING *`,
              [profile.email, profile.name, profile.avatarUrl],
            );
            dbUser = inserted.rows[0]!;
          }

          await client.query(
            `INSERT INTO oauth_accounts (provider, provider_user_id, user_id)
             VALUES ($1, $2, $3)
             ON CONFLICT (provider, provider_user_id) DO NOTHING`,
            [profile.provider, profile.providerUserId, dbUser.id],
          );
        }
        await client.query('COMMIT');
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }

      const user = await resolveUserDTO(mapUserRow(dbUser));
      const token = await signAuthToken({
        sub: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
      });
      const exchangeCode = await createOneTimeExchangeCode(token, user);
      return reply.redirect(`${env.FRONTEND_URL}/?oauthCode=${encodeURIComponent(exchangeCode)}`);
    } catch (err) {
      req.log.error(err, 'OAuth callback failed');
      return reply.redirect(`${env.FRONTEND_URL}/?authError=oauth_failed`);
    }
  });

  app.post('/api/auth/oauth/exchange', async (req, reply) => {
    const parsed = oauthExchangeSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Invalid exchange code' });
    }
    const result = await consumeOneTimeExchangeCode(parsed.data.code);
    if (!result) {
      return reply.code(401).send({ error: 'OAuth code expired or already used' });
    }
    return reply.code(200).send(result);
  });
}
