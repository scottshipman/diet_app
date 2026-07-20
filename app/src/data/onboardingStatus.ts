import type { Database } from '@nozbe/watermelondb';

import { getActiveConditionIds } from './activeConditions';

/**
 * Onboarding is considered complete once the user has selected at least
 * one condition — the check confirmed with the owner in Phase 2
 * (2026-07-19) for skipping straight to Main on a returning launch,
 * instead of always showing Onboarding regardless of prior completion
 * (Phase 1's behavior).
 */
export async function hasCompletedOnboarding(database: Database): Promise<boolean> {
  const activeConditionIds = await getActiveConditionIds(database);
  return activeConditionIds.length > 0;
}
