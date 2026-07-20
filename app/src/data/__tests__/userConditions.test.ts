import { createDatabase } from '../database';
import { getUserConditionSelections, saveUserConditionSelections } from '../userConditions';

describe('userConditions', () => {
  it('returns an empty array when nothing is selected', async () => {
    const database = createDatabase();
    expect(await getUserConditionSelections(database)).toEqual([]);
  });

  it('saves selections in priority order and reads them back', async () => {
    const database = createDatabase();

    await saveUserConditionSelections(database, [
      { conditionId: 'hypertension', notes: 'diagnosed 2020' },
      { conditionId: 'ckd' },
      { conditionId: 'type2_diabetes' },
    ]);

    const selections = await getUserConditionSelections(database);
    expect(selections).toEqual([
      { conditionId: 'hypertension', notes: 'diagnosed 2020' },
      { conditionId: 'ckd', notes: undefined },
      { conditionId: 'type2_diabetes', notes: undefined },
    ]);
  });

  it('replaces the previous selection set entirely on a second save (wipe-and-rewrite)', async () => {
    const database = createDatabase();

    await saveUserConditionSelections(database, [{ conditionId: 'hypertension' }, { conditionId: 'ckd' }]);
    await saveUserConditionSelections(database, [{ conditionId: 'adhd' }]);

    const selections = await getUserConditionSelections(database);
    expect(selections).toEqual([{ conditionId: 'adhd', notes: undefined }]);
  });
});
