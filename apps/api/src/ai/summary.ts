import { inningsSummarySchema, type InningsSummary } from '@krikbuzz/shared';
import { env } from '../env.js';
import { buildMatchFactSheet } from '../cricket/factSheet.js';
import { updateMatchInningsSummary } from '../db/queries.js';
import { getTotalActiveViewers } from '../redis/cache.js';
import { wsHub } from '../ws/hub.js';
import { generateGeminiText, isGeminiConfigured } from './gemini.js';

function buildFallbackSummary(
  team: string,
  runs: number,
  wickets: number,
  overs: string,
  topBatter: { name: string; runs: number; balls: number; fours: number; sixes: number } | null,
  bestBowler: { name: string; wickets: number; runs: number; overs: string } | null,
  highestOver: { over: number; runs: number } | null,
): InningsSummary {
  const h1 = topBatter
    ? `${topBatter.name} anchored the innings with ${topBatter.runs} off ${topBatter.balls} balls (${topBatter.fours}x4, ${topBatter.sixes}x6).`
    : `${team} closed on ${runs}/${wickets} from ${overs} overs.`;
  const h2 = bestBowler
    ? `${bestBowler.name} led the attack with ${bestBowler.wickets}/${bestBowler.runs} in ${bestBowler.overs} overs.`
    : `${wickets} wicket${wickets === 1 ? '' : 's'} fell across the ${overs} overs.`;
  const h3 = highestOver
    ? `Momentum peaked in Over ${highestOver.over}, which produced ${highestOver.runs} runs.`
    : `${team} posted a competitive total of ${runs} in ${overs} overs.`;

  return {
    headline: `${team} finish on ${runs}/${wickets} (${overs} ov)`,
    highlights: [h1, h2, h3],
    generatedAt: new Date().toISOString(),
    source: 'fallback',
  };
}

/**
 * G2: Generates an AI innings summary with EXACTLY 3 grounded highlights when an innings ends.
 */
export async function generateAndBroadcastInningsSummary(
  matchId: string,
  cycle: number,
  innings: 1 | 2,
): Promise<void> {
  try {
    const factSheet = await buildMatchFactSheet(matchId);
    if (!factSheet || factSheet.cycle !== cycle) return;

    const inn = factSheet.innings.find((i) => i.innings === innings);
    if (!inn) return;

    let summary: InningsSummary | null = null;

    if (isGeminiConfigured()) {
      const viewers = await getTotalActiveViewers(matchId);
      const hasLocalViewers = wsHub.getLocalViewerCount(matchId) > 0;
      if (viewers > 0 || hasLocalViewers) {
        const raw = await generateGeminiText({
          model: env.GEMINI_MODEL_REASONING,
          systemInstruction:
            'You summarize a completed cricket innings strictly from the JSON provided. Return ONLY JSON matching {"headline": string, "highlights": [string, string, string]} with EXACTLY 3 grounded highlights copying numbers verbatim. Never invent stats or context not in the JSON.',
          prompt: `Innings JSON:\n${JSON.stringify(inn)}`,
          maxOutputTokens: 600,
          temperature: 0.2,
          responseMimeType: 'application/json',
          disableThinking: true,
          timeoutMs: 8000,
        });

        if (raw) {
          try {
            const parsed = inningsSummarySchema.parse(JSON.parse(raw));
            summary = {
              headline: parsed.headline,
              highlights: parsed.highlights,
              generatedAt: new Date().toISOString(),
              source: 'gemini',
            };
          } catch {
            // Fall back if model didn't return exact 3-item tuple
          }
        }
      }
    }

    if (!summary) {
      summary = buildFallbackSummary(
        inn.battingTeam,
        inn.runs,
        inn.wickets,
        inn.overs,
        inn.topScorer,
        inn.bestBowler,
        inn.highestOver,
      );
    }

    await updateMatchInningsSummary(matchId, cycle, innings, summary);
    await wsHub.publish(matchId, {
      type: 'innings_summary',
      matchId,
      cycle,
      innings,
      summary,
    });
  } catch (err) {
    console.error(`[summary] failed for match=${matchId} innings=${innings}:`, err);
  }
}
