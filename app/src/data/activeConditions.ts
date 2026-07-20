import type { Database } from '@nozbe/watermelondb';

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
 */
export async function getActiveConditionIds(database: Database): Promise<ConditionId[]> {
  const rows = await database.get<UserCondition>('user_conditions').query().fetch();
  return rows.map((row) => row.conditionId as ConditionId);
}
