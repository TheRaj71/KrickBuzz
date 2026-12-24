import type { BallDTO, ScorecardDTO } from '@krikbuzz/shared';

export interface OfflineSnapshot {
  matchId: string;
  cycle: number;
  lastSeq: number;
  scorecard: ScorecardDTO;
  balls: BallDTO[];
  savedAt: string;
}

const PREFIX = 'krikbuzz:offline:';

export function saveOfflineSnapshot(snapshot: OfflineSnapshot): void {
  try {
    const trimmed: OfflineSnapshot = {
      ...snapshot,
      balls: snapshot.balls.slice(-80),
    };
    localStorage.setItem(`${PREFIX}${snapshot.matchId}`, JSON.stringify(trimmed));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadOfflineSnapshot(matchId: string): OfflineSnapshot | null {
  try {
    const raw = localStorage.getItem(`${PREFIX}${matchId}`);
    if (!raw) return null;
    return JSON.parse(raw) as OfflineSnapshot;
  } catch {
    return null;
  }
}

const AUTH_KEY = 'krikbuzz:auth';

export function saveStoredAuth(token: string, user: unknown): void {
  try {
    localStorage.setItem(AUTH_KEY, JSON.stringify({ token, user }));
  } catch {
    // ignore
  }
}

export function loadStoredAuth<T>(): { token: string; user: T } | null {
  try {
    const raw = localStorage.getItem(AUTH_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as { token: string; user: T };
  } catch {
    return null;
  }
}

export function clearStoredAuth(): void {
  try {
    localStorage.removeItem(AUTH_KEY);
  } catch {
    // ignore
  }
}
