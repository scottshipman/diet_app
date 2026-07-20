import { createDatabase } from '../database';
import { getActiveConditionIds } from '../activeConditions';
import type UserCondition from '../models/UserCondition';

describe('getActiveConditionIds', () => {
  it('returns an empty array when no conditions are selected', async () => {
    const database = createDatabase();
    expect(await getActiveConditionIds(database)).toEqual([]);
  });

  it('returns the conditionId of every user_conditions row', async () => {
    const database = createDatabase();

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

    const ids = await getActiveConditionIds(database);
    expect([...ids].sort()).toEqual(['ckd', 'hypertension']);
  });
});
