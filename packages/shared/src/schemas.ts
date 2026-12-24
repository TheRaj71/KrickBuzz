import { z } from 'zod';

export const signupSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(255),
  password: z.string().min(6, 'Password must be at least 6 characters').max(128),
  name: z.string().trim().min(1, 'Name is required').max(80),
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(255),
  password: z.string().min(1, 'Password is required').max(128),
});

export const oauthExchangeSchema = z.object({
  code: z.string().trim().min(8).max(256),
});

export const predictionBucketSchema = z.enum(['0-5', '6-10', '11+']);

export const createPredictionSchema = z.object({
  innings: z.coerce.number().int().min(1).max(2),
  over: z.coerce.number().int().min(1).max(50),
  bucket: predictionBucketSchema,
});

export const chatMessageSchema = z.object({
  text: z
    .string()
    .trim()
    .min(1, 'Message cannot be empty')
    .max(400, 'Message cannot exceed 400 characters'),
});

export const askQuestionSchema = z.object({
  question: z
    .string()
    .trim()
    .min(2, 'Please ask a question')
    .max(300, 'Question cannot exceed 300 characters'),
});

export const customOutcomeSchema = z.enum([
  '0',
  '1',
  '2',
  '3',
  '4',
  '6',
  'wicket',
  'wide',
  'no_ball',
]);

export const simulateSchema = z
  .object({
    action: z.enum(['ball', 'custom', 'pause', 'resume', 'reset']).default('ball'),
    outcome: customOutcomeSchema.optional(),
  })
  .default({ action: 'ball' });

export const createMatchSchema = z.object({
  id: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9][a-z0-9-_]{1,39}$/, 'Match ID must be 2-40 lowercase letters, numbers, - or _'),
  title: z.string().trim().min(3).max(120),
  teamA: z.string().trim().min(2).max(40),
  teamB: z.string().trim().min(2).max(40),
  oversLimit: z.coerce.number().int().min(1).max(50).default(10),
});

export const inningsSummarySchema = z.object({
  headline: z.string().trim().min(5).max(160),
  highlights: z.tuple([
    z.string().trim().min(5).max(220),
    z.string().trim().min(5).max(220),
    z.string().trim().min(5).max(220),
  ]),
});

export const pushSubscribeSchema = z.object({
  endpoint: z.string().url().max(2048),
  keys: z.object({
    p256dh: z.string().min(10).max(512),
    auth: z.string().min(6).max(256),
  }),
});

export const banUserSchema = z
  .object({
    reason: z.string().trim().max(300).optional(),
    matchId: z.string().trim().max(64).optional(),
  })
  .default({});

export const deleteChatSchema = z
  .object({
    reason: z.string().trim().max(300).optional(),
  })
  .default({});

export const promoteAdminSchema = z.object({
  userId: z.string().uuid(),
});

export const wsClientChatSchema = z.object({
  type: z.literal('chat'),
  text: chatMessageSchema.shape.text,
  token: z.string().optional(),
});
