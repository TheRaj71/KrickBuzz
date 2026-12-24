import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { mockGenerateGeminiText, mockIsGeminiConfigured } = vi.hoisted(() => ({
  mockGenerateGeminiText: vi.fn(),
  mockIsGeminiConfigured: vi.fn(() => true),
}));

vi.mock('../../src/ai/gemini.js', () => ({
  generateGeminiText: mockGenerateGeminiText,
  isGeminiConfigured: mockIsGeminiConfigured,
}));

import { env } from '../../src/env.js';
import {
  moderateChatMessage,
  normalizeLeetspeak,
  runDeterministicModeration,
} from '../../src/ai/moderation.js';

describe('Tiered chat moderation pipeline (isolated unit tests)', () => {
  const originalEnv = {
    JEV_API_KEY: env.JEV_API_KEY,
    JEV_API_URL: env.JEV_API_URL,
    JEV_TIMEOUT_MS: env.JEV_TIMEOUT_MS,
    JEV_BLOCK_THRESHOLD: env.JEV_BLOCK_THRESHOLD,
  };

  let fetchSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    env.JEV_API_KEY = 'test-jev-key-never-live';
    env.JEV_API_URL = 'https://api.typesafe.ai';
    env.JEV_TIMEOUT_MS = 2000;
    env.JEV_BLOCK_THRESHOLD = 0.65;

    mockIsGeminiConfigured.mockReturnValue(true);
    mockGenerateGeminiText.mockReset();

    // Stub globalThis.fetch so real .env keys or network never get called
    fetchSpy = vi.spyOn(globalThis, 'fetch').mockRejectedValue(
      new Error('Unexpected unmocked fetch call in moderation unit test'),
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
    env.JEV_API_KEY = originalEnv.JEV_API_KEY;
    env.JEV_API_URL = originalEnv.JEV_API_URL;
    env.JEV_TIMEOUT_MS = originalEnv.JEV_TIMEOUT_MS;
    env.JEV_BLOCK_THRESHOLD = originalEnv.JEV_BLOCK_THRESHOLD;
  });

  describe('Tier 1: Local pre-filter (Hinglish + profanity-en.json + obfuscation)', () => {
    it.each([
      'tu chutiya hai',
      'kya gandu bowling hai',
      'madarchod umpire',
      'oh bhadve',
      'harami player',
      'chup lodu',
      'randi rona band kar',
      'bhosad pappu',
      'kamine bowler',
      'tatti batting',
    ])('blocks Hinglish abuse "%s" at Tier 1 with zero AI calls', async (text) => {
      const decision = await moderateChatMessage(text);
      expect(decision.allowed).toBe(false);
      expect(decision.source).toBe('prefilter');
      expect(typeof decision.confidence).toBe('number');
      expect(decision.confidence).toBeGreaterThan(0);
      expect(fetchSpy).not.toHaveBeenCalled();
      expect(mockGenerateGeminiText).not.toHaveBeenCalled();
    });

    it.each([
      'what the fuck was that',
      'stop playing like a bitch',
      'total asshole move',
      'this fielding is bullshit',
      'you are a cunt',
    ])('blocks English profanity-en.json term "%s" at Tier 1 with zero AI calls', async (text) => {
      const decision = await moderateChatMessage(text);
      expect(decision.allowed).toBe(false);
      expect(decision.source).toBe('prefilter');
      expect(typeof decision.confidence).toBe('number');
      expect(decision.confidence).toBeGreaterThan(0);
      expect(fetchSpy).not.toHaveBeenCalled();
      expect(mockGenerateGeminiText).not.toHaveBeenCalled();
    });

    it.each([
      'f@ck this over',
      'stop acting like a b1tch',
      'chut1ya shot',
      'g@ndu captain',
      'm@darch0d call',
      'total assh0le',
      'chuuutiyaaa delivery',
      'gaaanduuu fielding',
      'maaaadarchod match',
    ])('catches leetspeak & repeated-char obfuscation "%s" at Tier 1 with zero AI calls', async (text) => {
      const decision = await moderateChatMessage(text);
      expect(decision.allowed).toBe(false);
      expect(decision.source).toBe('prefilter');
      expect(fetchSpy).not.toHaveBeenCalled();
      expect(mockGenerateGeminiText).not.toHaveBeenCalled();
    });

    it.each([
      'shuttlecock',
      'cocktail party in the stands',
      'longing for a six right now',
      'Pakistan needs 12 runs from 6 balls',
      'Pakistani fans are cheering loudly',
      'watching from the shopping mall',
      '455/3 is a massive total',
      'what a choke in the death over',
      'smash the bowler over mid-wicket',
    ])('avoids false positives on "%s" via exceptions, allow_partial, and word boundaries', async (text) => {
      expect(runDeterministicModeration(text)).toBeNull();

      fetchSpy.mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            answers: {
              should_block: { type: 'noul', noul: 0.04 },
              category: { type: 'choice', choice: 'clean_banter', confidence: 0.96 },
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      );

      const decision = await moderateChatMessage(text);
      expect(decision.allowed).toBe(true);
      expect(decision.source).toBe('jev');
      expect(mockGenerateGeminiText).not.toHaveBeenCalled();
    });

    it('preserves pure numeric scores in normalizeLeetspeak', () => {
      expect(normalizeLeetspeak('455/3 in 50 overs')).toBe('455/3 in 50 overs');
      expect(normalizeLeetspeak('B1tch')).toBe('bitch');
    });
  });

  describe('Tier 2: Jev (/v1/systemone) primary decision LLM', () => {
    it('blocks non-wordlist abusive message flagged by Jev with confidence and skips Gemini', async () => {
      fetchSpy.mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            answers: {
              should_block: { type: 'noul', noul: 0.91 },
              category: {
                type: 'choice',
                choice: 'harassment_or_threat',
                confidence: 0.89,
                probabilities: { clean_banter: 0.05, harassment_or_threat: 0.89 },
              },
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      );

      const decision = await moderateChatMessage('I hope the umpire gets hurt walking out tonight');
      expect(fetchSpy).toHaveBeenCalledTimes(1);
      const [url, init] = fetchSpy.mock.calls[0]!;
      expect(String(url)).toBe('https://api.typesafe.ai/v1/systemone');
      expect(init?.method).toBe('POST');
      expect((init?.headers as Record<string, string>)?.Authorization).toBe(
        'Bearer test-jev-key-never-live',
      );

      expect(decision.allowed).toBe(false);
      expect(decision.source).toBe('jev');
      expect(decision.confidence).toBeCloseTo(0.91, 4);
      expect(decision.reason).toContain('Jev');
      expect(mockGenerateGeminiText).not.toHaveBeenCalled();
    });

    it('blocks when Jev category is non-clean with >=0.70 confidence even if noul is below threshold', async () => {
      fetchSpy.mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            answers: {
              should_block: { type: 'noul', noul: 0.52 },
              category: { type: 'choice', choice: 'spam', confidence: 0.84 },
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      );

      const decision = await moderateChatMessage('DM me for guaranteed betting tips right now');
      expect(decision.allowed).toBe(false);
      expect(decision.source).toBe('jev');
      expect(decision.confidence).toBeCloseTo(0.84, 4);
      expect(mockGenerateGeminiText).not.toHaveBeenCalled();
    });

    it('allows clean cricket banter cleared by Jev and skips Gemini', async () => {
      fetchSpy.mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            answers: {
              should_block: { type: 'noul', noul: 0.08 },
              category: { type: 'choice', choice: 'clean_banter', confidence: 0.94 },
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      );

      const decision = await moderateChatMessage('Unbelievable yorker! Keep the pressure on!');
      expect(fetchSpy).toHaveBeenCalledTimes(1);
      expect(decision.allowed).toBe(true);
      expect(decision.source).toBe('jev');
      expect(decision.reason).toBeNull();
      expect(decision.confidence).toBeCloseTo(0.92, 4);
      expect(mockGenerateGeminiText).not.toHaveBeenCalled();
    });
  });

  describe('Tier 3: Automatic Gemini fallback when Jev fails', () => {
    it.each([
      {
        label: 'HTTP 500 from Jev',
        setupFetch: () =>
          fetchSpy.mockResolvedValueOnce(new Response('Internal error', { status: 500 })),
      },
      {
        label: 'network error from Jev',
        setupFetch: () => fetchSpy.mockRejectedValueOnce(new Error('ECONNRESET')),
      },
      {
        label: 'timeout (AbortError) from Jev',
        setupFetch: () => {
          const err = new Error('The operation was aborted');
          err.name = 'AbortError';
          fetchSpy.mockRejectedValueOnce(err);
        },
      },
      {
        label: 'malformed JSON from Jev',
        setupFetch: () =>
          fetchSpy.mockResolvedValueOnce(
            new Response('not valid json {{{', {
              status: 200,
              headers: { 'Content-Type': 'application/json' },
            }),
          ),
      },
      {
        label: 'schema-invalid JSON from Jev',
        setupFetch: () =>
          fetchSpy.mockResolvedValueOnce(
            new Response(JSON.stringify({ answers: { unexpected: true } }), {
              status: 200,
              headers: { 'Content-Type': 'application/json' },
            }),
          ),
      },
    ])('falls back to Gemini on $label and blocks abusive text', async ({ setupFetch }) => {
      setupFetch();
      mockGenerateGeminiText.mockResolvedValueOnce(
        JSON.stringify({
          allowed: false,
          reason: 'Targeted personal harassment detected.',
          confidence: 0.93,
        }),
      );

      const decision = await moderateChatMessage('Everybody should boycott and harass this player');
      expect(fetchSpy).toHaveBeenCalledTimes(1);
      expect(mockGenerateGeminiText).toHaveBeenCalledTimes(1);
      expect(decision.allowed).toBe(false);
      expect(decision.source).toBe('gemini_fallback');
      expect(decision.confidence).toBeCloseTo(0.93, 4);
      expect(decision.reason).toContain('Targeted personal harassment');
    });

    it('falls back to Gemini on Jev failure and allows clean banter', async () => {
      fetchSpy.mockResolvedValueOnce(new Response('Service unavailable', { status: 503 }));
      mockGenerateGeminiText.mockResolvedValueOnce(
        JSON.stringify({
          allowed: true,
          reason: '',
          confidence: 0.95,
        }),
      );

      const decision = await moderateChatMessage('Great catch at deep square leg!');
      expect(fetchSpy).toHaveBeenCalledTimes(1);
      expect(mockGenerateGeminiText).toHaveBeenCalledTimes(1);
      expect(decision.allowed).toBe(true);
      expect(decision.source).toBe('gemini_fallback');
      expect(decision.reason).toBeNull();
      expect(decision.confidence).toBeCloseTo(0.95, 4);
    });

    it('fails open with source="fallback" if both Jev and Gemini fail', async () => {
      fetchSpy.mockRejectedValueOnce(new Error('network down'));
      mockGenerateGeminiText.mockResolvedValueOnce(null);

      const decision = await moderateChatMessage('Need 18 off 6 balls, thriller!');
      expect(decision.allowed).toBe(true);
      expect(decision.source).toBe('fallback');
    });
  });
});
