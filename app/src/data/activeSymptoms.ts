import type { Database } from '@nozbe/watermelondb';

import { getHealthDataConsentStatus } from './healthDataConsent';
import { getUserSymptomEntries } from './userSymptoms';

/**
 * The symptom-side counterpart to `activeConditions.ts`'s
 * `getActiveConditionIds` — the user's currently-logged symptom ids, for
 * feeding a calculation (symptom-nutrient correlation highlighting,
 * red-flag routing), consent-gated the same way and for the same reason:
 * if Health Data Collection Consent isn't currently granted, this returns
 * an empty array regardless of what's actually stored in `user_symptoms`,
 * so a revoke behaves as "no symptoms were ever logged" for every
 * calculation that reads through here.
 *
 * Deliberately a separate function from `getUserSymptomEntries`
 * (`data/userSymptoms.ts`), not a gate added to that one directly —
 * `SymptomChecklist` (the editor) and `OnboardingSummaryScreen` (the
 * recap) both call `getUserSymptomEntries` directly and must keep showing
 * the user's real stored selections: the editor is already unreachable
 * without consent (`HealthDataConsentGate`) and re-granting consent should
 * instantly restore its prior state, not show it empty; the recap is a
 * confirmation of what was entered, not a threshold calculation. This
 * function exists only for the one call site that actually needs
 * consent-aware behavior — `TrackerScreen.tsx`'s feed into
 * `evaluateSymptomCorrelations`.
 */
export async function getActiveSymptomIds(database: Database): Promise<string[]> {
  const consent = await getHealthDataConsentStatus(database);
  if (!consent.granted) {
    return [];
  }
  const entries = await getUserSymptomEntries(database);
  return entries.map((entry) => entry.symptomId);
}
