import { createDatabase } from '../database';
import { getActiveConditionIds } from '../activeConditions';
import { grantHealthDataConsent, revokeHealthDataConsent } from '../healthDataConsent';
import type UserCondition from '../models/UserCondition';

async function seedTwoConditions(database: ReturnType<typeof createDatabase>) {
  await database.write(async () => {
    await database.get<UserCondition>('user_conditions').create((uc) => {
      uc.conditionId = 'hypertension';
      uc.priority = 1;
    });
    await database.get<UserCondition>('user_conditions').create((uc) => {
      uc.conditionId = 'ckd';
      uc.priority = 2;
    });
  });
}

describe('getActiveConditionIds', () => {
  it('returns an empty array when no conditions are selected', async () => {
    const database = createDatabase();
    await grantHealthDataConsent(database);
    expect(await getActiveConditionIds(database)).toEqual([]);
  });

  it('returns the conditionId of every user_conditions row, once consent is granted', async () => {
    const database = createDatabase();
    await seedTwoConditions(database);
    await grantHealthDataConsent(database);

    const ids = await getActiveConditionIds(database);
    expect([...ids].sort()).toEqual(['ckd', 'hypertension']);
  });

  it('returns an empty array when consent has never been granted, even with real stored conditions (owner clarification, 2026-07-29: revoked/ungranted consent must behave as "no conditions were ever selected")', async () => {
    const database = createDatabase();
    await seedTwoConditions(database);

    expect(await getActiveConditionIds(database)).toEqual([]);
  });

  it('returns an empty array after consent is revoked, without deleting the underlying rows', async () => {
    const database = createDatabase();
    await seedTwoConditions(database);
    await grantHealthDataConsent(database);
    expect(await getActiveConditionIds(database)).toHaveLength(2);

    await revokeHealthDataConsent(database);
    expect(await getActiveConditionIds(database)).toEqual([]);

    // The rows themselves are untouched — re-granting restores them
    // instantly, without the user re-entering anything.
    await grantHealthDataConsent(database);
    expect([...(await getActiveConditionIds(database))].sort()).toEqual(['ckd', 'hypertension']);
  });
});
