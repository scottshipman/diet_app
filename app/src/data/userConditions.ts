import { Q } from '@nozbe/watermelondb';
import type { Database } from '@nozbe/watermelondb';

import type UserCondition from './models/UserCondition';
import type { ConditionId } from '../engine/types';

export interface UserConditionSelection {
  conditionId: ConditionId;
  notes?: string;
}

/** Current selections, ordered by priority (1 = highest). */
export async function getUserConditionSelections(database: Database): Promise<UserConditionSelection[]> {
  const rows = await database.get<UserCondition>('user_conditions').query(Q.sortBy('priority', Q.asc)).fetch();
  // WatermelonDB stores an unset optional @text field as null; normalize to
  // undefined so this module's return type doesn't leak that storage detail.
  return rows.map((row) => ({ conditionId: row.conditionId as ConditionId, notes: row.notes ?? undefined }));
}

/**
 * Replaces the entire user_conditions table with `selections`, in order
 * (priority = 1-based position in the array). The table holds at most 5
 * rows (the cap-of-5 rule, enforced by the UI layer before this is
 * called), so wipe-and-rewrite on every save is simpler than diffing
 * individual row changes and just as correct at this size.
 */
export async function saveUserConditionSelections(
  database: Database,
  selections: UserConditionSelection[]
): Promise<void> {
  await database.write(async () => {
    const existing = await database.get<UserCondition>('user_conditions').query().fetch();
    for (const row of existing) {
      await row.destroyPermanently();
    }
    for (const [index, selection] of selections.entries()) {
      await database.get<UserCondition>('user_conditions').create((row) => {
        row.conditionId = selection.conditionId;
        row.priority = index + 1;
        row.notes = selection.notes;
      });
    }
  });
}
