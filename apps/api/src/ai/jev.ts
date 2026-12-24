import { z } from 'zod';
import { env } from '../env.js';
import { jevFallbackTotal } from '../metrics/prometheus.js';

const jevSystemOneResponseSchema = z.object({
  answers: z.object({
    should_block: z.object({
      type: z.literal('noul'),
      noul: z.number().finite().min(0).max(1),
    }),
    category: z.object({
      type: z.literal('choice'),
      choice: z.string().min(1),
      confidence: z.number().finite().min(0).max(1),
      probabilities: z.record(z.number()).optional(),
    }),
  }),
});

export interface JevModerationResult {
  allowed: boolean;
  reason: string | null;
  confidence: number;
  category: string;
  noul: number;
  probabilities?: Record<string, number>;
}

export function isJevConfigured(): boolean {
  return Boolean(env.JEV_API_KEY && env.JEV_API_KEY.trim().length > 0);
}

/**
 * Tier 2 moderation via Typesafe AI Jev (`POST /v1/systemone`).
 * Returns null on missing key, timeout, non-2xx HTTP, or Zod validation failure
 * so the caller automatically falls back to Tier 3 (Gemini).
 */
export async function moderateWithJev(text: string): Promise<JevModerationResult | null> {
  if (!isJevConfigured()) {
    jevFallbackTotal.inc({ reason: 'unconfigured' });
    return null;
  }

  const baseUrl = env.JEV_API_URL.replace(/\/+$/, '');
  const endpoint = `${baseUrl}/v1/systemone`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), env.JEV_TIMEOUT_MS);

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.JEV_API_KEY.trim()}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: env.JEV_MODEL,
        state: {
          message: text,
          channel: 'Live cricket fan chat',
        },
        questions: {
          should_block: {
            type: 'noul',
            instructions:
              "Should this live cricket fan chat message be blocked? Block profanity, slurs, personal abuse, hate speech, harassment, violent threats, explicit sexual content, scam/spam links, AND obfuscated/misspelled romanized Hindi/Hinglish profanity (including vowel-dropped or merged slang like 'behnkigend', 'chitiyapa', 'lnd', 'bhsdk', 'mdrchd', 'bc', 'mc'). Allow friendly cricket banter such as 'what a choke', 'smash the bowler', or 'worst over ever'.",
          },
          category: {
            type: 'choice',
            instructions: 'Classify this cricket fan chat message.',
            criteria: {
              clean_banter: 'Normal cricket enthusiasm, frustration at match play, or friendly banter',
              profanity_or_abuse: 'Profanity, slurs, or personal insults',
              harassment_or_threat: 'Hate speech, targeted harassment, or threats',
              sexual_or_shock: 'Explicit sexual or shock content',
              spam: 'Spam links, scams, or unsolicited promotion',
            },
          },
        },
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      const reason = response.status >= 500 ? 'http_5xx' : 'http_4xx';
      jevFallbackTotal.inc({ reason });
      console.warn(`[jev] systemone returned HTTP ${response.status}`);
      return null;
    }

    let rawJson: unknown;
    try {
      rawJson = await response.json();
    } catch {
      jevFallbackTotal.inc({ reason: 'invalid_response' });
      return null;
    }

    const parsed = jevSystemOneResponseSchema.safeParse(rawJson);
    if (!parsed.success) {
      jevFallbackTotal.inc({ reason: 'invalid_response' });
      console.warn('[jev] systemone response failed schema validation');
      return null;
    }

    const { should_block, category } = parsed.data.answers;
    const noulProb = should_block.noul;
    const categoryBlocked = category.choice !== 'clean_banter' && category.confidence >= 0.7;
    const blocked = noulProb >= env.JEV_BLOCK_THRESHOLD || categoryBlocked;

    const confidence = blocked
      ? Math.max(noulProb, category.choice !== 'clean_banter' ? category.confidence : 0)
      : 1 - noulProb;

    return {
      allowed: !blocked,
      reason: blocked ? `Flagged by Jev AI (${category.choice}, p=${confidence.toFixed(2)})` : null,
      confidence,
      category: category.choice,
      noul: noulProb,
      probabilities: category.probabilities,
    };
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      jevFallbackTotal.inc({ reason: 'timeout' });
      console.warn(`[jev] systemone timed out after ${env.JEV_TIMEOUT_MS}ms`);
    } else {
      jevFallbackTotal.inc({ reason: 'network_error' });
      const msg = err instanceof Error ? err.message : String(err);
      console.warn(`[jev] systemone request failed: ${msg}`);
    }
    return null;
  } finally {
    clearTimeout(timer);
  }
}
