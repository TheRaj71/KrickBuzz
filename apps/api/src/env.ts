import 'dotenv/config';
import { z } from 'zod';
import crypto from 'node:crypto';

const boolFromEnv = z
  .union([z.boolean(), z.string()])
  .transform((v) => (typeof v === 'boolean' ? v : v.toLowerCase() === 'true' || v === '1'));

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  HOST: z.string().default('0.0.0.0'),
  INSTANCE_ID: z.string().default(() => `api-${crypto.randomBytes(3).toString('hex')}`),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),
  CORS_ORIGIN: z.string().default('*'),
  FRONTEND_URL: z.string().default('http://localhost:5173'),

  DATABASE_URL: z.string().min(1).default('postgres://postgres:postgres@localhost:5432/krikbuzz'),
  REDIS_URL: z.string().min(1).default('redis://localhost:6379'),
  UPSTASH_REDIS_REST_URL: z.string().default(''),
  UPSTASH_REDIS_REST_TOKEN: z.string().default(''),

  JWT_SECRET: z.string().default('dev-only-insecure-secret-change-me-in-production-32bytes'),
  JWT_EXPIRES_IN: z.string().default('7d'),

  ADMIN_EMAIL: z.string().trim().toLowerCase().default('admin@krikbuzz.live'),
  ADMIN_PASSWORD: z.string().default('admin123'),
  ADMIN_NAME: z.string().default('Match Admin'),
  METRICS_TOKEN: z.string().default(''),

  ENABLE_SIMULATOR: boolFromEnv.default(true),
  SINGLE_INSTANCE_ECO: boolFromEnv.default(false),
  DEMO_OVERS: z.coerce.number().int().min(1).max(50).default(10),
  DEMO_BALL_INTERVAL_MS: z.coerce.number().int().min(500).max(10000).default(2500),
  DEMO_INNINGS_BREAK_MS: z.coerce.number().int().min(1000).max(60000).default(10000),
  DEMO_POST_MATCH_RESET_MS: z.coerce.number().int().min(2000).max(120000).default(12000),

  GEMINI_API_KEY: z.string().default(''),
  GEMINI_MODEL_FAST: z.string().default('gemini-3.5-flash-lite'),
  GEMINI_MODEL_REASONING: z.string().default('gemini-3.8-flash'),
  AI_COMMENTARY_RPM: z.coerce.number().int().min(1).max(120).default(18),
  AI_TIMEOUT_MS: z.coerce.number().int().min(1000).max(20000).default(4000),

  JEV_API_KEY: z.string().default(''),
  JEV_API_URL: z
    .preprocess((v) => (v === '' ? undefined : v), z.string().url().default('https://api.typesafe.ai'))
    .transform((u) => u.replace(/\/+$/, '')),
  JEV_MODEL: z.string().default('jev-latest'),
  JEV_TIMEOUT_MS: z.coerce.number().int().min(500).max(20000).default(5000),
  JEV_BLOCK_THRESHOLD: z.coerce.number().min(0.1).max(0.99).default(0.65),

  OAUTH_REDIRECT_BASE_URL: z.string().default('http://localhost:4000'),
  GOOGLE_CLIENT_ID: z.string().default(''),
  GOOGLE_CLIENT_SECRET: z.string().default(''),
  GITHUB_CLIENT_ID: z.string().default(''),
  GITHUB_CLIENT_SECRET: z.string().default(''),

  VAPID_PUBLIC_KEY: z.string().default(''),
  VAPID_PRIVATE_KEY: z.string().default(''),
  VAPID_SUBJECT: z.string().default('mailto:admin@krikbuzz.live'),

  AWS_ENDPOINT_URL_S3: z.string().default(''),
  AWS_ACCESS_KEY_ID: z.string().default(''),
  AWS_SECRET_ACCESS_KEY: z.string().default(''),
  AWS_REGION: z.string().default('us-east-2'),
  S3_BUCKET: z.string().default('krickbuzz'),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;

if (env.NODE_ENV === 'production' && env.JWT_SECRET.length < 32) {
  console.error('FATAL: JWT_SECRET must be at least 32 characters in production.');
  process.exit(1);
}

if (env.NODE_ENV === 'production' && env.ADMIN_PASSWORD === 'admin123') {
  console.warn('WARNING: ADMIN_PASSWORD is using the default value. Please set a strong password in production.');
}
