import { SignJWT, jwtVerify } from 'jose';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { Role } from '@krikbuzz/shared';
import { env } from '../env.js';
import { pool } from '../db/pool.js';

const secretKey = new TextEncoder().encode(env.JWT_SECRET);

export interface AuthTokenPayload {
  sub: string;
  email: string;
  name: string;
  role: Role;
}

declare module 'fastify' {
  interface FastifyRequest {
    authUser?: AuthTokenPayload;
  }
}

export async function signAuthToken(payload: AuthTokenPayload): Promise<string> {
  return new SignJWT({
    email: payload.email,
    name: payload.name,
    role: payload.role,
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(payload.sub)
    .setIssuedAt()
    .setExpirationTime(env.JWT_EXPIRES_IN)
    .sign(secretKey);
}

export async function verifyAuthToken(token: string): Promise<AuthTokenPayload | null> {
  try {
    const { payload } = await jwtVerify(token, secretKey, { algorithms: ['HS256'] });
    const sub = typeof payload.sub === 'string' ? payload.sub : '';
    const email = typeof payload.email === 'string' ? payload.email : '';
    const name = typeof payload.name === 'string' ? payload.name : '';
    const role = payload.role === 'admin' || payload.role === 'fan' ? payload.role : null;
    if (!sub || !email || !role) return null;
    return { sub, email, name, role };
  } catch {
    return null;
  }
}

function extractBearerToken(req: FastifyRequest): string | null {
  const header = req.headers.authorization;
  if (!header) return null;
  const [scheme, token] = header.split(' ');
  if (!scheme || scheme.toLowerCase() !== 'bearer' || !token) return null;
  return token.trim() || null;
}

export async function optionalAuth(req: FastifyRequest): Promise<void> {
  const token = extractBearerToken(req);
  if (!token) return;
  const user = await verifyAuthToken(token);
  if (user) {
    req.authUser = user;
  }
}

export async function requireAuth(req: FastifyRequest, reply: FastifyReply): Promise<void> {
  const token = extractBearerToken(req);
  if (!token) {
    reply.code(401).send({ error: 'Authentication required (Bearer token missing)' });
    return;
  }
  const user = await verifyAuthToken(token);
  if (!user) {
    reply.code(401).send({ error: 'Invalid or expired token' });
    return;
  }
  req.authUser = user;
}

export async function requireAdmin(req: FastifyRequest, reply: FastifyReply): Promise<void> {
  await requireAuth(req, reply);
  if (reply.sent || !req.authUser) return;

  const res = await pool.query<{ role: Role }>('SELECT role FROM users WHERE id = $1', [
    req.authUser.sub,
  ]);
  const row = res.rows[0];
  if (!row) {
    reply.code(401).send({ error: 'User not found' });
    return;
  }
  if (row.role !== 'admin') {
    reply.code(403).send({ error: 'Admin role required' });
    return;
  }
  req.authUser = { ...req.authUser, role: 'admin' };
}
