import type { Database } from '@nozbe/watermelondb';

import { getActiveConditionIds } from './activeConditions';
import type OnboardingCompletion from './models/OnboardingCompletion';

/**
 * Onboarding is considered complete if the user has selected at least one
 * condition, OR has reached the Summary screen and tapped Finish at least
 * once — the check confirmed with the owner in Phase 2 (2026-07-19) for
 * skipping straight to Main on a returning launch, instead of always
 * showing Onboarding regardless of prior completion (Phase 1's behavior).
 *
 * The second clause (2026-07-24) exists because declining Health Data
 * Collection Consent now skips straight from Conditions/Symptoms to Food
 * Preferences (OnboardingStack.tsx), so a user can legitimately finish
 * onboarding with zero conditions selected. Without it, that user would
 * be sent back to Welcome on every relaunch, forever, with no way to
 * reach Main short of consenting and picking a condition — the original
 * condition-count check alone can't distinguish "never finished
 * onboarding" from "finished it, but declined."
 */
export async function hasCompletedOnboarding(database: Database): Promise<boolean> {
  const activeConditionIds = await getActiveConditionIds(database);
  if (activeConditionIds.length > 0) {
    return true;
  }
  const finishedRows = await database.get<OnboardingCompletion>('onboarding_completion').query().fetch();
  return finishedRows.length > 0;
}

/**
 * Called once, from OnboardingSummaryScreen's Finish button — regardless
 * of whether any condition was ever selected, so this is the one signal
 * `hasCompletedOnboarding` above can rely on even for a user who declined
 * consent and skipped straight through. Idempotent: a second call is a
 * no-op rather than accumulating rows, since presence alone is the flag.
 */
export async function markOnboardingFinished(database: Database): Promise<void> {
  await database.write(async () => {
    const existing = await database.get<OnboardingCompletion>('onboarding_completion').query().fetch();
    if (existing.length === 0) {
      await database.get<OnboardingCompletion>('onboarding_completion').create(() => {});
    }
  });
}
