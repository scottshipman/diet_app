import { createDatabase } from '../database';
import { getUserSymptomEntries, saveUserSymptomEntries } from '../userSymptoms';

describe('userSymptoms', () => {
  it('returns an empty array when nothing is logged', async () => {
    const database = createDatabase();
    expect(await getUserSymptomEntries(database)).toEqual([]);
  });

  it('saves entries and reads them back', async () => {
    const database = createDatabase();

    await saveUserSymptomEntries(database, [
      { symptomId: 'persistent-fatigue' },
      { symptomId: 'restless-legs' },
    ]);

    const entries = await getUserSymptomEntries(database);
    expect(entries).toEqual([{ symptomId: 'persistent-fatigue' }, { symptomId: 'restless-legs' }]);
  });

  it('replaces the previous entry set entirely on a second save (wipe-and-rewrite)', async () => {
    const database = createDatabase();

    await saveUserSymptomEntries(database, [{ symptomId: 'persistent-fatigue' }]);
    await saveUserSymptomEntries(database, [{ symptomId: 'chronic-constipation' }]);

    const entries = await getUserSymptomEntries(database);
    expect(entries).toEqual([{ symptomId: 'chronic-constipation' }]);
  });
});
