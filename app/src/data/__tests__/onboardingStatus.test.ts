import { createDatabase } from '../database';
import { hasCompletedOnboarding } from '../onboardingStatus';
import { saveUserConditionSelections } from '../userConditions';

describe('hasCompletedOnboarding', () => {
  it('is false when no conditions have been selected', async () => {
    const database = createDatabase();
    expect(await hasCompletedOnboarding(database)).toBe(false);
  });

  it('is true once at least one condition has been selected', async () => {
    const database = createDatabase();
    await saveUserConditionSelections(database, [{ conditionId: 'hypertension' }]);
    expect(await hasCompletedOnboarding(database)).toBe(true);
  });
});
