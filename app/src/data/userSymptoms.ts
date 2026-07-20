import { Q } from '@nozbe/watermelondb';
import type { Database } from '@nozbe/watermelondb';

import type UserSymptom from './models/UserSymptom';

export type SymptomFrequency = 'occasional' | 'frequent' | 'persistent';

/**
 * Per the owner's decision (2026-07-19): the design guide's checklist uses
 * one combined segmented control (Occasional/Frequent/Persistent) per
 * symptom, not two independent severity and frequency inputs. `frequency`
 * carries the label; `severity` carries its 1-3 rank, kept in sync so the
 * schema's two fields (from Phase 1, before this UI decision) both stay
 * meaningful rather than one going unused.
 */
export const SYMPTOM_FREQUENCY_SEVERITY: Record<SymptomFrequency, number> = {
  occasional: 1,
  frequent: 2,
  persistent: 3,
};

export interface UserSymptomEntry {
  symptomId: string;
  frequency: SymptomFrequency;
  notes?: string;
}

export async function getUserSymptomEntries(database: Database): Promise<UserSymptomEntry[]> {
  const rows = await database.get<UserSymptom>('user_symptoms').query(Q.sortBy('created_at', Q.asc)).fetch();
  // WatermelonDB stores an unset optional @text field as null; normalize to
  // undefined so this module's return type doesn't leak that storage detail.
  return rows.map((row) => ({
    symptomId: row.symptomId,
    frequency: row.frequency as SymptomFrequency,
    notes: row.notes ?? undefined,
  }));
}

/**
 * Replaces the entire user_symptoms table with `entries` — Phase 2's
 * checklist model is "symptoms currently experienced, with a
 * characteristic each", not a repeating time-stamped log (that's a
 * plausible future extension, not what this UI supports), so each
 * symptomId appears at most once and wipe-and-rewrite is the correct
 * semantics for a checklist save, same reasoning as user_conditions.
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
        row.frequency = entry.frequency;
        row.severity = SYMPTOM_FREQUENCY_SEVERITY[entry.frequency];
        row.notes = entry.notes;
        row.loggedAt = now;
      });
    }
  });
}
