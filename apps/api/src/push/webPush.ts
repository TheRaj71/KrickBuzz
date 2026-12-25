import webPush from 'web-push';
import type { BallDTO, ScorecardDTO } from '@krikbuzz/shared';
import { env } from '../env.js';
import { deletePushSubscription, getAllPushSubscriptions } from '../db/queries.js';

let configured = false;

export function isPushEnabled(): boolean {
  return configured;
}

export function initWebPush(): void {
  if (env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY) {
    webPush.setVapidDetails(env.VAPID_SUBJECT, env.VAPID_PUBLIC_KEY, env.VAPID_PRIVATE_KEY);
    configured = true;
  }
}

export async function sendWicketPushNotifications(
  ball: BallDTO,
  scorecard: ScorecardDTO,
): Promise<void> {
  if (!configured || !ball.isWicket) return;

  try {
    const subs = await getAllPushSubscriptions();
    if (subs.length === 0) return;

    const payload = JSON.stringify({
      title: `WICKET! ${scorecard.battingTeam} ${scorecard.runs}/${scorecard.wickets}`,
      body: `${ball.dismissedBatter ?? ball.striker} out (${ball.wicketKind ?? 'wicket'}) b ${ball.bowler} — Over ${ball.overLabel}`,
      matchId: ball.matchId,
      kind: 'wickets',
      seq: ball.seq,
      tag: `wicket-${ball.matchId}-${ball.cycle}-${ball.seq}`,
    });

    await Promise.allSettled(
      subs.map(async (sub) => {
        try {
          await webPush.sendNotification(
            {
              endpoint: sub.endpoint,
              keys: { p256dh: sub.p256dh, auth: sub.auth },
            },
            payload,
            { TTL: 60 },
          );
        } catch (err: unknown) {
          const status = (err as { statusCode?: number }).statusCode;
          // Auto-clean expired/unsubscribed endpoints
          if (status === 404 || status === 410) {
            await deletePushSubscription(sub.endpoint).catch((delErr) => {
              console.error('[web-push] failed to prune stale subscription:', delErr);
            });
          }
        }
      }),
    );
  } catch (err) {
    console.error('[web-push] dispatch error:', err);
  }
}
