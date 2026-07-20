import { createDatabase } from '../database';
import { getUserSymptomEntries, saveUserSymptomEntries, SYMPTOM_FREQUENCY_SEVERITY } from '../userSymptoms';
import type UserSymptom from '../models/UserSymptom';

describe('userSymptoms', () => {
  it('returns an empty array when nothing is logged', async () => {
    const database = createDatabase();
    expect(await getUserSymptomEntries(database)).toEqual([]);
  });

  it('saves entries and reads them back with severity derived from frequency', async () => {
    const database = createDatabase();

    await saveUserSymptomEntries(database, [
      { symptomId: 'persistent-fatigue', frequency: 'persistent', notes: 'worse in the afternoon' },
      { symptomId: 'restless-legs', frequency: 'occasional' },
    ]);

    const entries = await getUserSymptomEntries(database);
    expect(entries).toEqual([
      { symptomId: 'persistent-fatigue', frequency: 'persistent', notes: 'worse in the afternoon' },
      { symptomId: 'restless-legs', frequency: 'occasional', notes: undefined },
    ]);
  });

  it('replaces the previous entry set entirely on a second save (wipe-and-rewrite)', async () => {
    const database = createDatabase();

    await saveUserSymptomEntries(database, [{ symptomId: 'persistent-fatigue', frequency: 'frequent' }]);
    await saveUserSymptomEntries(database, [{ symptomId: 'chronic-constipation', frequency: 'occasional' }]);

    const entries = await getUserSymptomEntries(database);
    expect(entries).toEqual([{ symptomId: 'chronic-constipation', frequency: 'occasional', notes: undefined }]);
  });

  it('keeps the schema-level severity field in sync with the frequency label', async () => {
    const database = createDatabase();
    await saveUserSymptomEntries(database, [{ symptomId: 'joint-pain-stiffness', frequency: 'frequent' }]);

    const [row] = await database.get<UserSymptom>('user_symptoms').query().fetch();
    expect(row.severity).toBe(SYMPTOM_FREQUENCY_SEVERITY.frequent);
    expect(row.severity).toBe(2);
  });
});
