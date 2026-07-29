import { createDatabase } from '../database';
import { getActiveSymptomIds } from '../activeSymptoms';
import { grantHealthDataConsent, revokeHealthDataConsent } from '../healthDataConsent';
import { saveUserSymptomEntries } from '../userSymptoms';

describe('getActiveSymptomIds', () => {
  it('returns an empty array when no symptoms are logged', async () => {
    const database = createDatabase();
    await grantHealthDataConsent(database);
    expect(await getActiveSymptomIds(database)).toEqual([]);
  });

  it('returns the symptomId of every logged symptom, once consent is granted', async () => {
    const database = createDatabase();
    await grantHealthDataConsent(database);
    await saveUserSymptomEntries(database, [
      { symptomId: 'persistent-fatigue' },
      { symptomId: 'brain-fog-trouble-concentrating' },
    ]);

    const ids = await getActiveSymptomIds(database);
    expect([...ids].sort()).toEqual(['brain-fog-trouble-concentrating', 'persistent-fatigue']);
  });

  it('returns an empty array when consent has never been granted, even with real logged symptoms (owner clarification, 2026-07-29: revoked/ungranted consent must behave as "no symptoms were ever logged")', async () => {
    const database = createDatabase();
    await saveUserSymptomEntries(database, [{ symptomId: 'persistent-fatigue' }]);

    expect(await getActiveSymptomIds(database)).toEqual([]);
  });

  it('returns an empty array after consent is revoked, without deleting the underlying rows', async () => {
    const database = createDatabase();
    await grantHealthDataConsent(database);
    await saveUserSymptomEntries(database, [{ symptomId: 'persistent-fatigue' }]);
    expect(await getActiveSymptomIds(database)).toEqual(['persistent-fatigue']);

    await revokeHealthDataConsent(database);
    expect(await getActiveSymptomIds(database)).toEqual([]);

    // The row itself is untouched — re-granting restores it instantly.
    await grantHealthDataConsent(database);
    expect(await getActiveSymptomIds(database)).toEqual(['persistent-fatigue']);
  });
});
