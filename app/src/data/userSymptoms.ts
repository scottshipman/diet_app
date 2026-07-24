import { Q } from '@nozbe/watermelondb';
import type { Database } from '@nozbe/watermelondb';

import type UserSymptom from './models/UserSymptom';

export interface UserSymptomEntry {
  symptomId: string;
}

export async function getUserSymptomEntries(database: Database): Promise<UserSymptomEntry[]> {
  const rows = await database.get<UserSymptom>('user_symptoms').query(Q.sortBy('created_at', Q.asc)).fetch();
  return rows.map((row) => ({ symptomId: row.symptomId }));
}

/**
 * Replaces the entire user_symptoms table with `entries` — Phase 2's
 * checklist model is "symptoms currently experienced", not a repeating
 * time-stamped log (that's a plausible future extension, not what this UI
 * supports), so each symptomId appears at most once and wipe-and-rewrite
 * is the correct semantics for a checklist save, same reasoning as
 * user_conditions.
 */
export async function saveUserSymptomEntries(database: Database, entries: UserSymptomEntry[]): Promise<void> {
  await database.write(async () => {
    const existing = await database.get<UserSymptom>('user_symptoms').query().fetch();
    for (const row of existing) {
      await row.destroyPermanently();
    }
    const now = new Date();
    for (const entry of entries) {
      await database.get<UserSymptom>('user_symptoms').create((row) => {
        row.symptomId = entry.symptomId;
        row.loggedAt = now;
      });
    }
  });
}
