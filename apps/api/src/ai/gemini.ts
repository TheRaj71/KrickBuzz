import { GoogleGenAI } from '@google/genai';
import { env } from '../env.js';

let aiClient: GoogleGenAI | null = null;

export function isGeminiConfigured(): boolean {
  return Boolean(env.GEMINI_API_KEY && env.GEMINI_API_KEY.trim().length > 0);
}

function getClient(): GoogleGenAI | null {
  if (!isGeminiConfigured()) return null;
  if (!aiClient) {
    aiClient = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });
  }
  return aiClient;
}

export interface GenerateTextOptions {
  model: string;
  systemInstruction: string;
  prompt: string;
  maxOutputTokens?: number;
  temperature?: number;
  responseMimeType?: 'text/plain' | 'application/json';
  disableThinking?: boolean;
  timeoutMs?: number;
}

/**
 * Safe Gemini wrapper with AbortSignal timeout and zero uncaught crashes.
 * Returns null when Gemini is unconfigured, timed out, or rate-limited so callers
 * can apply grounded deterministic fallbacks.
 */
export async function generateGeminiText(opts: GenerateTextOptions): Promise<string | null> {
  const client = getClient();
  if (!client) return null;

  const timeoutMs = opts.timeoutMs ?? env.AI_TIMEOUT_MS;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await client.models.generateContent({
      model: opts.model,
      contents: opts.prompt,
      config: {
        systemInstruction: opts.systemInstruction,
        maxOutputTokens: opts.maxOutputTokens ?? 512,
        temperature: opts.temperature ?? 0.3,
        responseMimeType: opts.responseMimeType,
        ...(opts.disableThinking ? { thinkingConfig: { thinkingBudget: 0 } } : {}),
        abortSignal: controller.signal,
      },
    });
    const text = response.text?.trim();
    return text && text.length > 0 ? text : null;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.warn(`[gemini] call failed (model=${opts.model}): ${msg}`);
    return null;
  } finally {
    clearTimeout(timer);
  }
}
