import { createDatabase } from '../database';
import { hasCompletedOnboarding, markOnboardingFinished } from '../onboardingStatus';
import { saveUserConditionSelections } from '../userConditions';
import { grantHealthDataConsent } from '../healthDataConsent';

describe('hasCompletedOnboarding', () => {
  it('is false when no conditions have been selected and onboarding was never finished', async () => {
    const database = createDatabase();
    expect(await hasCompletedOnboarding(database)).toBe(false);
  });

  it('is true once at least one condition has been selected (with consent granted — the only way ConditionPicker/saveUserConditionSelections is ever reachable for real, since it always sits behind HealthDataConsentGate)', async () => {
    const database = createDatabase();
    await grantHealthDataConsent(database);
    await saveUserConditionSelections(database, [{ conditionId: 'hypertension' }]);
    expect(await hasCompletedOnboarding(database)).toBe(true);
  });

  it('is false for a selected condition without consent granted (regression, 2026-07-29 — getActiveConditionIds is consent-gated; this state is unreachable through the real UI, but hasCompletedOnboarding must not rely on stored rows alone)', async () => {
    const database = createDatabase();
    await saveUserConditionSelections(database, [{ conditionId: 'hypertension' }]);
    expect(await hasCompletedOnboarding(database)).toBe(false);
  });

  it('is true once onboarding has been marked finished, even with zero conditions (declined-consent path)', async () => {
    const database = createDatabase();
    await markOnboardingFinished(database);
    expect(await hasCompletedOnboarding(database)).toBe(true);
  });
});

describe('markOnboardingFinished', () => {
  it('is idempotent — a second call does not create a second row', async () => {
    const database = createDatabase();
    await markOnboardingFinished(database);
    await markOnboardingFinished(database);

    const rows = await database.get('onboarding_completion').query().fetch();
    expect(rows).toHaveLength(1);
  });
});
