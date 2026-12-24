import type { BallDTO } from '@krikbuzz/shared';
import { env } from '../env.js';
import { updateBallCommentary } from '../db/queries.js';
import {
  consumeCommentaryQuota,
  getTotalActiveViewers,
  updateCachedBallCommentary,
} from '../redis/cache.js';
import { wsHub } from '../ws/hub.js';
import { generateGeminiText, isGeminiConfigured } from './gemini.js';

function pickTemplate(options: string[], seed: number): string {
  return options[Math.abs(seed) % options.length] ?? options[0] ?? '';
}

/**
 * Deterministic, ball-data-only commentary fallback.
 * Uses strictly the fields on the BallDTO — never invents external context.
 * Rotates through varied broadcast lines when zero viewers are watching to save AI tokens.
 */
export function buildFallbackCommentary(ball: BallDTO): string {
  const lead = `${ball.overLabel}: ${ball.bowler} to ${ball.striker}`;
  if (ball.isWicket) {
    const out = ball.dismissedBatter ?? ball.striker;
    const kind = (ball.wicketKind ?? 'out').replace('_', ' ');
    return pickTemplate(
      [
        `${lead} — OUT! ${out} dismissed (${kind}) by ${ball.bowler}.`,
        `${lead} — Breakthrough! ${ball.bowler} removes ${out} (${kind}).`,
        `${lead} — WICKET! ${out} has to walk back (${kind}).`,
      ],
      ball.seq,
    );
  }
  if (ball.extraType === 'wide') {
    return pickTemplate(
      [
        `${lead} — Wide ball, ${ball.totalRuns} extra run${ball.totalRuns === 1 ? '' : 's'} added.`,
        `${lead} — Strays down the line, called wide (+${ball.totalRuns}).`,
      ],
      ball.seq,
    );
  }
  if (ball.extraType === 'no_ball') {
    const batNote = ball.runsBatter > 0 ? ` plus ${ball.runsBatter} off the bat` : '';
    return `${lead} — No ball! Free hit coming up (${ball.totalRuns} total${batNote}).`;
  }
  if (ball.extraType === 'bye' || ball.extraType === 'leg_bye') {
    const label = ball.extraType === 'leg_bye' ? 'leg bye' : 'bye';
    return `${lead} — ${ball.runsExtras} ${label}${ball.runsExtras === 1 ? '' : 's'} taken.`;
  }
  if (ball.runsBatter === 6) {
    return pickTemplate(
      [
        `${lead} — SIX! ${ball.striker} launches ${ball.bowler} cleanly over the rope.`,
        `${lead} — Maximum! Huge strike from ${ball.striker} for six.`,
        `${lead} — Right out of the middle, ${ball.striker} sends it sailing for SIX.`,
      ],
      ball.seq,
    );
  }
  if (ball.runsBatter === 4) {
    return pickTemplate(
      [
        `${lead} — FOUR! Crisp stroke by ${ball.striker} for a boundary.`,
        `${lead} — Timed cleanly by ${ball.striker}, races away for FOUR.`,
        `${lead} — Pierces the gap! Four more off ${ball.striker}'s bat.`,
      ],
      ball.seq,
    );
  }
  if (ball.runsBatter === 0) {
    return pickTemplate(
      [
        `${lead} — Dot ball. Tight line from ${ball.bowler} keeps ${ball.striker} quiet.`,
        `${lead} — No run. Disciplined length from ${ball.bowler}.`,
        `${lead} — Defended solidly by ${ball.striker}, no score.`,
        `${lead} — Good pressure from ${ball.bowler}, another dot delivery.`,
      ],
      ball.seq,
    );
  }
  if (ball.runsBatter === 1) {
    return pickTemplate(
      [
        `${lead} — Single taken, ${ball.striker} rotates the strike.`,
        `${lead} — Worked away for 1 run, keeps the scoreboard ticking.`,
        `${lead} — Quick single stolen off ${ball.bowler}.`,
      ],
      ball.seq,
    );
  }
  return pickTemplate(
    [
      `${lead} — ${ball.runsBatter} runs taken, smart running between the wickets.`,
      `${lead} — Pushed into space for ${ball.runsBatter} runs.`,
    ],
    ball.seq,
  );
}

/**
 * M6a: Generates a single line of AI commentary strictly from the ball data,
 * asynchronously AFTER the ball event is already broadcast so the live feed is never blocked.
 * Includes active-viewer + distributed RPM quota protection for the 24/7 demo loop.
 */
export async function generateAndBroadcastCommentary(ball: BallDTO): Promise<void> {
  let commentary: string | null = null;

  if (isGeminiConfigured()) {
    try {
      const viewers = await getTotalActiveViewers(ball.matchId);
      const hasLocalViewers = wsHub.getLocalViewerCount(ball.matchId) > 0;
      if ((viewers > 0 || hasLocalViewers) && (await consumeCommentaryQuota(env.AI_COMMENTARY_RPM))) {
        const ballData = JSON.stringify({
          overLabel: ball.overLabel,
          innings: ball.innings,
          bowler: ball.bowler,
          striker: ball.striker,
          nonStriker: ball.nonStriker,
          runsBatter: ball.runsBatter,
          runsExtras: ball.runsExtras,
          extraType: ball.extraType,
          totalRuns: ball.totalRuns,
          isWicket: ball.isWicket,
          wicketKind: ball.wicketKind,
          dismissedBatter: ball.dismissedBatter,
        });

        const generated = await generateGeminiText({
          model: env.GEMINI_MODEL_FAST,
          systemInstruction:
            'You are a crisp cricket commentator. Write EXACTLY ONE lively sentence (max 22 words) describing ONLY this single delivery from the JSON provided. Never invent match totals, stadium names, weather, crowd reactions, or career stats not present in the JSON. Output plain text only.',
          prompt: `Delivery JSON: ${ballData}`,
          maxOutputTokens: 160,
          temperature: 0.4,
          timeoutMs: 4000,
        });

        if (generated) {
          commentary = generated.replace(/^["']|["']$/g, '').replace(/\s+/g, ' ').trim();
        }
      }
    } catch {
      // Fall through cleanly to deterministic commentary
    }
  }

  if (!commentary) {
    commentary = buildFallbackCommentary(ball);
  }

  try {
    // Include cycle in UPDATE so delayed commentary from an old cycle never clobbers a new cycle
    await updateBallCommentary(ball.matchId, ball.cycle, ball.seq, commentary);
    await updateCachedBallCommentary(ball.matchId, ball.cycle, ball.seq, commentary);
    await wsHub.publish(ball.matchId, {
      type: 'commentary',
      matchId: ball.matchId,
      cycle: ball.cycle,
      seq: ball.seq,
      commentary,
    });
  } catch (err) {
    console.error('[commentary] persist/broadcast failed:', err);
  }
}
