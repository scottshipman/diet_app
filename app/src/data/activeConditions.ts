import type { Database } from '@nozbe/watermelondb';

import { getHealthDataConsentStatus } from './healthDataConsent';
import type UserCondition from './models/UserCondition';
import type { ConditionId } from '../engine/types';

/**
 * The user's active conditions, per Phase 2's "cap of 5" model — every row
 * in user_conditions IS an active selection, there's no separate boolean
 * flag to filter on.
 *
 * Takes a `Database` instance rather than importing the app-wide singleton
 * directly, deliberately: this keeps the function pure and easy to unit
 * test against a fresh in-memory `createDatabase()` (see
 * `__tests__/activeConditions.test.ts`), and lets UI callers (e.g.
 * RecipeDetailScreen) be tested under jest-expo without ever triggering
 * WatermelonDB's real native SQLiteAdapter setup — see
 * `RecipeDetailScreen.test.tsx` for how that's mocked.
 *
 * Consent-gated (owner clarification, 2026-07-29): if Health Data
 * Collection Consent isn't currently granted — never granted, or granted
 * then revoked — this returns an empty array regardless of what's actually
 * stored in `user_conditions`. Every threshold calculation in the app
 * (Tracker, Recipe Detail, Planner) reads active conditions through this
 * one function, so gating it here is what makes revoking consent behave
 * as "no conditions were ever selected" everywhere at once, without
 * needing a separate check at each call site. The underlying rows are
 * deliberately left untouched, not deleted — see
 * `revokeHealthDataConsent`'s own doc comment (`data/healthDataConsent.ts`)
 * for why: re-granting consent should instantly restore prior selections,
 * not require re-entering them.
 */
export async function getActiveConditionIds(database: Database): Promise<ConditionId[]> {
  const consent = await getHealthDataConsentStatus(database);
  if (!consent.granted) {
    return [];
  }
  const rows = await database.get<UserCondition>('user_conditions').query().fetch();
  return rows.map((row) => row.conditionId as ConditionId);
}
