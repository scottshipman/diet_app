import { signedGet } from './signedFetch';

/** Bundled default — used whenever the backend is unreachable, which this
 * app is otherwise fully tolerant of (local-first). Kept identical to the
 * backend's own default (`infra/lib/backend-stack.ts`'s
 * `DRIP_SCHEDULE_DAYS`) so the two only diverge once the owner
 * deliberately changes the deployed value. */
export const DEFAULT_DRIP_SCHEDULE_DAYS = [2, 5, 7, 14];

interface ConfigResponse {
  dripScheduleDays: number[];
}

/**
 * Fetches the plan-gap drip schedule from `GET /config` (owner-configured
 * via a plain Lambda env var, see backend/src/handlers/api.ts — no app
 * rebuild needed to change it). No local persistence: re-fetched every
 * time `notificationScheduler.ts`'s orchestrator runs, in-memory only for
 * that call — a low-stakes tuning value doesn't need a cache table, and
 * falling back to the bundled default on any failure (network, auth,
 * malformed response) is simpler and keeps this app's offline-first
 * posture intact.
 */
export async function getDripScheduleDays(): Promise<number[]> {
  try {
    const response = await signedGet('/config');
    if (!response.ok) {
      return DEFAULT_DRIP_SCHEDULE_DAYS;
    }
    const data = (await response.json()) as ConfigResponse;
    if (!Array.isArray(data.dripScheduleDays) || data.dripScheduleDays.some((n) => typeof n !== 'number')) {
      return DEFAULT_DRIP_SCHEDULE_DAYS;
    }
    return data.dripScheduleDays;
  } catch {
    return DEFAULT_DRIP_SCHEDULE_DAYS;
  }
}
