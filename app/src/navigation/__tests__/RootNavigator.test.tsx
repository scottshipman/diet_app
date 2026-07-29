import { render, screen, fireEvent, waitFor } from '@testing-library/react-native';
import RootNavigator from '../RootNavigator';

/**
 * Assertions target each screen's unique body copy rather than short
 * labels like "Settings" or "Tracker" — those labels are deliberately
 * reused across a tab bar button, a stack header, and/or an in-body
 * heading, so `getByText` on the short label is ambiguous once a tab has
 * been visited. Presses on short labels are still fine at the moment
 * they're pressed, because React Navigation lazy-mounts unvisited tabs/
 * stack screens, so only one instance of the label exists at press time.
 *
 * Every screen that touches WatermelonDB (RecipeDetailScreen,
 * ConditionPicker, SymptomChecklist, FoodPreferencesForm,
 * NotificationPreferencesForm, OnboardingSummaryScreen, TrackerScreen,
 * AddLogEntryScreen, and RootNavigator's own onboarding-complete check) is
 * reachable somewhere in this tree, so all data modules are mocked here —
 * the same RN-Haste-resolution problem documented in app/README.md
 * "Testing". Business-rule-level behavior (cap-of-5 deprioritize,
 * severity/frequency mapping, cross-condition conflict rendering, the
 * notification form's required-day/time gating) has its own dedicated
 * component tests; this file only proves the navigation wiring itself.
 */
// `allRecipes` (hand-authored + ~1,072 ingested MyPlate recipes) is
// pinned back down to just the 15 hand-authored ones for this file, same
// as MealSuggestionChatScreen.test.tsx/PlannerSuggestionSheetScreen.test.tsx
// — several suggestion-flow assertions below depend on a specific recipe
// surviving `shortlistCandidatesByQuery`'s cap (Phase 8 follow-up,
// 2026-07-22), which the much larger real corpus no longer guarantees.
jest.mock('../../providers/mock/allRecipes', () => ({
  ALL_RECIPES: jest.requireActual('../../providers/mock/recipes').SEED_RECIPES,
}));
jest.mock('../../data', () => ({ database: {} }));
// Wholesale-mocked, same reasoning as RealExplanationProvider/
// RealMealSuggestionProvider/RealNutrientDataProvider below: this module
// transitively imports `expo-notifications` and `signedFetch.ts` (which
// throws at import time without real app.json expo.extra config under
// jest) — RootNavigator only needs to know it doesn't crash when called,
// not exercise real scheduling behavior (covered by
// notificationScheduler.test.ts).
jest.mock('../../domains/notifications/notificationScheduler', () => ({
  recomputeAndScheduleNotifications: jest.fn(),
}));
jest.mock('../../data/activeConditions');
jest.mock('../../data/onboardingStatus');
jest.mock('../../data/userConditions');
jest.mock('../../data/userSymptoms');
jest.mock('../../data/healthDataConsent');
jest.mock('../../data/foodPreferences');
jest.mock('../../data/notificationPreferences');
jest.mock('../../data/favoriteRecipes');
// Partial mock, not a blanket auto-mock: getTodayRange/getRollingWeekRange
// are pure date math (no DB access) that TrackerScreen relies on to
// actually run — only the DB-touching functions need mocking here.
jest.mock('../../data/foodLog', () => ({
  ...jest.requireActual('../../data/foodLog'),
  getFoodLogEntriesInRange: jest.fn(),
  getAllFoodLogEntries: jest.fn(),
  deleteFoodLogEntry: jest.fn(),
  logManualFoodEntry: jest.fn(),
  logRecipeEntry: jest.fn(),
}));
// Same partial-mock reasoning as foodLog above: getPlannerWeekDates/
// getFatigueLookbackStartDate are pure date math Planner/PlanMyWeekScreen
// rely on to actually run.
jest.mock('../../data/plannedMeals', () => ({
  ...jest.requireActual('../../data/plannedMeals'),
  getPlannedMealsForDates: jest.fn(),
  getAllPlannedMeals: jest.fn(),
  getPlannedMealsSince: jest.fn(),
  setPlannedMeal: jest.fn(),
  clearPlannedMeal: jest.fn(),
}));
jest.mock('../../data/shoppingListChecks');
// Phase 14 — new module, no functions used by any other screen this file
// already mocks individually.
jest.mock('../../data/earnedBadges');
// RecipeDetailScreen/TrackerScreen (Phase 7) both instantiate this at
// module scope — mocked so this integration test never depends on
// app.json's expo.extra config or a real network call, same reasoning as
// every other module mocked in this file.
jest.mock('../../providers/real/RealExplanationProvider', () => ({
  RealExplanationProvider: class {
    explain() {
      return Promise.reject(new Error('no network in tests'));
    }
  },
}));
// MealSuggestionChatScreen (Phase 8) instantiates this at module scope —
// same reasoning as RealExplanationProvider above.
const mockSuggest = jest.fn();
jest.mock('../../providers/real/RealMealSuggestionProvider', () => ({
  RealMealSuggestionProvider: class {
    suggest(...args: unknown[]) {
      return mockSuggest(...args);
    }
  },
}));
// AddLogEntryScreen instantiates this at module scope (swapped in from
// MockNutrientDataProvider 2026-07-22, once the backend's live USDA
// routes/Cognito/secret were confirmed deployed) — same reasoning as
// RealExplanationProvider above. Delegates to the real
// MockNutrientDataProvider/its 12-food fixture list (incl. "Banana, 1
// medium", used below) so the manual food-entry flow keeps exercising
// real UI wiring without a live network call.
jest.mock('../../providers/real/RealNutrientDataProvider', () => ({
  RealNutrientDataProvider: jest.requireActual('../../providers/mock/MockNutrientDataProvider')
    .MockNutrientDataProvider,
}));

import { getActiveConditionIds } from '../../data/activeConditions';
import { hasCompletedOnboarding, markOnboardingFinished } from '../../data/onboardingStatus';
import { getUserConditionSelections, saveUserConditionSelections } from '../../data/userConditions';
import { getUserSymptomEntries, saveUserSymptomEntries } from '../../data/userSymptoms';
import { getHealthDataConsentStatus, grantHealthDataConsent } from '../../data/healthDataConsent';
import { getFoodPreferences, saveFoodPreferences } from '../../data/foodPreferences';
import { getNotificationPreferences, saveNotificationPreferences } from '../../data/notificationPreferences';
import { getFoodLogEntriesInRange, getAllFoodLogEntries, logManualFoodEntry } from '../../data/foodLog';
import { getFavoriteRecipeIds } from '../../data/favoriteRecipes';
import {
  getPlannedMealsForDates,
  getAllPlannedMeals,
  getPlannedMealsSince,
  getPlannerWeekDates,
  setPlannedMeal,
} from '../../data/plannedMeals';
import { getEarnedBadges } from '../../data/earnedBadges';
import { clearAllChecks, getCheckedItemKeys, setItemChecked } from '../../data/shoppingListChecks';

const mockedGetActiveConditionIds = getActiveConditionIds as jest.Mock;
const mockedHasCompletedOnboarding = hasCompletedOnboarding as jest.Mock;
const mockedMarkOnboardingFinished = markOnboardingFinished as jest.Mock;
const mockedGetUserConditionSelections = getUserConditionSelections as jest.Mock;
const mockedSaveUserConditionSelections = saveUserConditionSelections as jest.Mock;
const mockedGetUserSymptomEntries = getUserSymptomEntries as jest.Mock;
const mockedSaveUserSymptomEntries = saveUserSymptomEntries as jest.Mock;
const mockedGetHealthDataConsentStatus = getHealthDataConsentStatus as jest.Mock;
const mockedGrantHealthDataConsent = grantHealthDataConsent as jest.Mock;
const mockedGetFoodPreferences = getFoodPreferences as jest.Mock;
const mockedSaveFoodPreferences = saveFoodPreferences as jest.Mock;
const mockedGetNotificationPreferences = getNotificationPreferences as jest.Mock;
const mockedSaveNotificationPreferences = saveNotificationPreferences as jest.Mock;
const mockedGetFoodLogEntriesInRange = getFoodLogEntriesInRange as jest.Mock;
const mockedGetAllFoodLogEntries = getAllFoodLogEntries as jest.Mock;
const mockedLogManualFoodEntry = logManualFoodEntry as jest.Mock;
const mockedGetFavoriteRecipeIds = getFavoriteRecipeIds as jest.Mock;
const mockedGetPlannedMealsForDates = getPlannedMealsForDates as jest.Mock;
const mockedGetAllPlannedMeals = getAllPlannedMeals as jest.Mock;
const mockedGetPlannedMealsSince = getPlannedMealsSince as jest.Mock;
const mockedGetEarnedBadges = getEarnedBadges as jest.Mock;
const mockedSetPlannedMeal = setPlannedMeal as jest.Mock;
const mockedGetCheckedItemKeys = getCheckedItemKeys as jest.Mock;
const mockedSetItemChecked = setItemChecked as jest.Mock;
const mockedClearAllChecks = clearAllChecks as jest.Mock;

beforeEach(() => {
  jest.clearAllMocks();
  mockedGetActiveConditionIds.mockResolvedValue([]);
  // Most tests below only care about the Main tab tree, not onboarding
  // itself, so default to "already onboarded" and let the two dedicated
  // onboarding tests override this to false.
  mockedHasCompletedOnboarding.mockResolvedValue(true);
  mockedMarkOnboardingFinished.mockResolvedValue(undefined);
  mockedGetUserConditionSelections.mockResolvedValue([]);
  mockedSaveUserConditionSelections.mockResolvedValue(undefined);
  mockedGetUserSymptomEntries.mockResolvedValue([]);
  mockedSaveUserSymptomEntries.mockResolvedValue(undefined);
  // Health Data Collection Consent (MHMDA/SB 370) defaults to already
  // granted here, same reasoning as hasCompletedOnboarding above — this
  // file proves navigation wiring, not the consent gate's own behavior
  // (see HealthDataConsentGate.test.tsx/HealthDataConsentForm.test.tsx/
  // HealthDataConsentScreen.test.tsx), except for the one dedicated test
  // below that overrides this to prove the gate is actually wired in.
  mockedGetHealthDataConsentStatus.mockResolvedValue({
    granted: true,
    consentVersion: '1',
    grantedAt: new Date('2026-07-24T00:00:00Z'),
  });
  mockedGrantHealthDataConsent.mockResolvedValue(undefined);
  mockedGetFoodPreferences.mockResolvedValue(null);
  mockedSaveFoodPreferences.mockResolvedValue(undefined);
  mockedGetNotificationPreferences.mockResolvedValue(null);
  mockedSaveNotificationPreferences.mockResolvedValue(undefined);
  mockedGetFoodLogEntriesInRange.mockResolvedValue([]);
  mockedGetAllFoodLogEntries.mockResolvedValue([]);
  mockedLogManualFoodEntry.mockResolvedValue(undefined);
  mockedGetFavoriteRecipeIds.mockResolvedValue(new Set());
  mockedGetPlannedMealsForDates.mockResolvedValue([]);
  mockedGetAllPlannedMeals.mockResolvedValue([]);
  mockedGetPlannedMealsSince.mockResolvedValue([]);
  mockedGetEarnedBadges.mockResolvedValue([]);
  mockedSetPlannedMeal.mockResolvedValue(undefined);
  mockedGetCheckedItemKeys.mockResolvedValue(new Set());
  mockedSetItemChecked.mockResolvedValue(undefined);
  mockedClearAllChecks.mockResolvedValue(undefined);
  mockSuggest.mockReset();
});

describe('RootNavigator', () => {
  it('shows the onboarding wizard when onboarding is not yet complete', async () => {
    mockedHasCompletedOnboarding.mockResolvedValue(false);
    await render(<RootNavigator />);

    // WelcomeScreen renders the "Convita" wordmark image (Phase-13-adjacent
    // rebrand, 2026-07-22), not a plain "Welcome" Text node — assert on its
    // accessibility label instead.
    expect(await screen.findByLabelText('Convita')).toBeOnTheScreen();
  });

  it('skips straight to Main when onboarding is already complete', async () => {
    mockedHasCompletedOnboarding.mockResolvedValue(true);
    await render(<RootNavigator />);

    expect(await screen.findByText(/Ready to plan the week ahead/)).toBeOnTheScreen();
    expect(screen.queryByLabelText('Convita')).toBeNull();
  });

  it('walks through the full onboarding wizard: Welcome -> Conditions -> Symptoms -> FoodPreferences -> Notifications -> Summary -> Main', async () => {
    mockedHasCompletedOnboarding.mockResolvedValue(false);
    await render(<RootNavigator />);
    await screen.findByLabelText('Convita');

    // WelcomeScreen is a two-step intro (2026-07-24): "Continue" past the
    // regulatory disclaimer, then "Get started" past the privacy blurb.
    await fireEvent.press(screen.getByText('Continue'));
    await fireEvent.press(await screen.findByText('Get started'));
    await screen.findByText('Conditions');
    await fireEvent.press(screen.getByText('Next'));

    await screen.findByText('Symptoms');
    await fireEvent.press(screen.getByText('Next'));

    await screen.findByText('Food preferences');
    // Keep the mocked getters in sync with what's "saved", the same way
    // the real DB-backed functions would behave, so the Summary screen's
    // recap reflects each step's choice rather than the beforeEach default.
    mockedSaveFoodPreferences.mockImplementation(async (_db, prefs) => {
      mockedGetFoodPreferences.mockResolvedValue(prefs);
    });
    await fireEvent.press(screen.getByText('Vegan'));
    await fireEvent.press(screen.getByText('Next'));

    await screen.findByText('Notifications');
    mockedSaveNotificationPreferences.mockImplementation(async (_db, prefs) => {
      mockedGetNotificationPreferences.mockResolvedValue(prefs);
    });
    await fireEvent.press(screen.getByText('Sun'));
    await fireEvent.press(screen.getByText('Evening (6:00 PM)'));
    await fireEvent.press(screen.getByText('Next'));

    expect(await screen.findByText('No conditions selected yet.')).toBeOnTheScreen();
    expect(screen.getByText('No symptoms logged.')).toBeOnTheScreen();
    // Not asserting the food-preferences recap text itself here — "Vegan"
    // is also a still-mounted chip label on the previous stack screen
    // (native-stack keeps pushed screens mounted), so it's ambiguous here.
    // Covered precisely by FoodPreferencesForm.test.tsx instead.
    expect(screen.getByText(/Weekly reminder: Sunday at 18:00/)).toBeOnTheScreen();

    await fireEvent.press(screen.getByText('Finish'));
    expect(await screen.findByText(/Ready to plan the week ahead/)).toBeOnTheScreen();
    expect(mockedMarkOnboardingFinished).toHaveBeenCalledTimes(1);
  });

  it('declining Health Data Collection Consent at Conditions skips straight to Food preferences (Symptoms never shown), and Finish still reaches Main with zero conditions', async () => {
    mockedHasCompletedOnboarding.mockResolvedValue(false);
    mockedGetHealthDataConsentStatus.mockResolvedValue({ granted: false, consentVersion: null, grantedAt: null });
    await render(<RootNavigator />);
    await screen.findByLabelText('Convita');

    await fireEvent.press(screen.getByText('Continue'));
    await fireEvent.press(await screen.findByText('Get started'));

    // Gated — the consent form shows instead of the real ConditionPicker
    // (whose own "Conditions" heading never mounts, so it's not asserted
    // on here — only the native stack header's title prop would say
    // "Conditions", which isn't a queryable Text node).
    expect(await screen.findByText('Health Information Privacy')).toBeOnTheScreen();
    expect(screen.queryByText('Select up to 5 conditions.')).toBeNull();

    await fireEvent.press(screen.getByText('I Do Not Consent'));

    // Symptoms is skipped entirely — straight to Food preferences.
    expect(await screen.findByText('Food preferences')).toBeOnTheScreen();
    expect(screen.queryByText('Symptoms')).toBeNull();
    expect(mockedGrantHealthDataConsent).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByText('Next'));

    await screen.findByText('Notifications');
    mockedSaveNotificationPreferences.mockImplementation(async (_db, prefs) => {
      mockedGetNotificationPreferences.mockResolvedValue(prefs);
    });
    await fireEvent.press(screen.getByText('Sun'));
    await fireEvent.press(screen.getByText('Evening (6:00 PM)'));
    await fireEvent.press(screen.getByText('Next'));

    expect(await screen.findByText('No conditions selected yet.')).toBeOnTheScreen();

    await fireEvent.press(screen.getByText('Finish'));

    // Even with zero conditions ever selected, Finish still reaches Main —
    // markOnboardingFinished is what makes a future relaunch skip straight
    // to Main too, instead of re-showing Onboarding forever (see
    // data/onboardingStatus.ts).
    expect(await screen.findByText(/Ready to plan the week ahead/)).toBeOnTheScreen();
    expect(mockedMarkOnboardingFinished).toHaveBeenCalledTimes(1);
  });

  it('Summary\'s "Edit" link returns straight back to Summary with the fresh recap, instead of forcing the rest of the wizard again (owner-reported bug, fixed 2026-07-29)', async () => {
    mockedHasCompletedOnboarding.mockResolvedValue(false);
    mockedGetHealthDataConsentStatus.mockResolvedValue({ granted: false, consentVersion: null, grantedAt: null });
    await render(<RootNavigator />);
    await screen.findByLabelText('Convita');

    // Reach Summary the fast way: decline consent, skip through the rest.
    await fireEvent.press(screen.getByText('Continue'));
    await fireEvent.press(await screen.findByText('Get started'));
    await fireEvent.press(await screen.findByText('I Do Not Consent'));
    await fireEvent.press(await screen.findByText('Next')); // Food preferences
    await screen.findByText('Notifications');
    mockedSaveNotificationPreferences.mockImplementation(async (_db, prefs) => {
      mockedGetNotificationPreferences.mockResolvedValue(prefs);
    });
    await fireEvent.press(screen.getByText('Sun'));
    await fireEvent.press(screen.getByText('Evening (6:00 PM)'));
    await fireEvent.press(screen.getByText('Next'));

    expect(await screen.findByText("You’re all set")).toBeOnTheScreen();
    expect(screen.getByText('No conditions selected yet.')).toBeOnTheScreen();

    // Edit Conditions from Summary.
    await fireEvent.press(screen.getAllByText('Edit')[0]);

    // Consent was declined earlier and never persisted — the gate shows
    // again, exactly as it should for a real re-entry.
    expect(await screen.findByText('Health Information Privacy')).toBeOnTheScreen();
    mockedGetHealthDataConsentStatus.mockResolvedValue({
      granted: true,
      consentVersion: '2',
      grantedAt: new Date(),
    });
    await fireEvent.press(screen.getByText('I Consent'));

    await fireEvent.press(await screen.findByText('Hypertension (High Blood Pressure)'));
    await fireEvent.press(await screen.findByText('Got it'));
    mockedSaveUserConditionSelections.mockImplementation(async () => {
      mockedGetUserConditionSelections.mockResolvedValue([{ conditionId: 'hypertension' }]);
    });
    await fireEvent.press(screen.getByText('Next'));

    // The bug: this used to always continue forward to Symptoms (then
    // FoodPreferences, then NotificationPreferences) instead of returning
    // here — asserting we're back on Summary, not Symptoms, is the crux.
    expect(await screen.findByText("You’re all set")).toBeOnTheScreen();
    expect(screen.getByText('Hypertension (High Blood Pressure)')).toBeOnTheScreen();
    expect(screen.queryByText('No conditions selected yet.')).toBeNull();
  });

  it('shows a re-triable error, not a permanently stuck "Finishing…" button, when finishing onboarding fails (owner-reported bug, fixed 2026-07-29)', async () => {
    mockedHasCompletedOnboarding.mockResolvedValue(false);
    await render(<RootNavigator />);
    await screen.findByLabelText('Convita');

    await fireEvent.press(screen.getByText('Continue'));
    await fireEvent.press(await screen.findByText('Get started'));
    await fireEvent.press(screen.getByText('Next')); // Conditions, none selected
    await fireEvent.press(await screen.findByText('Next')); // Symptoms, none logged
    await fireEvent.press(await screen.findByText('Next')); // Food preferences
    await screen.findByText('Notifications');
    mockedSaveNotificationPreferences.mockImplementation(async (_db, prefs) => {
      mockedGetNotificationPreferences.mockResolvedValue(prefs);
    });
    await fireEvent.press(screen.getByText('Sun'));
    await fireEvent.press(screen.getByText('Evening (6:00 PM)'));
    await fireEvent.press(screen.getByText('Next'));

    mockedMarkOnboardingFinished.mockRejectedValueOnce(new Error('write failed'));
    await fireEvent.press(await screen.findByText('Finish'));

    expect(await screen.findByText(/Something went wrong finishing setup/)).toBeOnTheScreen();
    // Not stuck on "Finishing…" forever, and never silently reached Main.
    expect(screen.getByText('Finish')).toBeOnTheScreen();
    expect(screen.queryByText('Finishing…')).toBeNull();
    expect(screen.queryByText(/Ready to plan the week ahead/)).toBeNull();

    // Re-triable: the same tap succeeds once the underlying write does.
    await fireEvent.press(screen.getByText('Finish'));
    expect(await screen.findByText(/Ready to plan the week ahead/)).toBeOnTheScreen();
  });

  it.each([
    ['Tracker', /Nothing logged yet today/],
    ['Cookbook', /No favorites yet/],
    ['Progress', /Level 1/],
  ])('navigates from Planner to the %s tab', async (tabLabel, bodyPattern) => {
    await render(<RootNavigator />);
    await screen.findByText(/Ready to plan the week ahead/);

    await fireEvent.press(screen.getByText(tabLabel));
    expect(await screen.findByText(bodyPattern)).toBeOnTheScreen();
  });

  it('navigates Settings tab -> Conditions, Symptoms, Food preferences, and Notifications editors', async () => {
    mockedGetUserConditionSelections.mockResolvedValue([{ conditionId: 'ckd' }]);
    await render(<RootNavigator />);
    await screen.findByText(/Ready to plan the week ahead/);

    await fireEvent.press(screen.getByText('Settings'));
    expect(await screen.findByText('Export my data')).toBeOnTheScreen();

    await fireEvent.press(screen.getByText('Conditions'));
    expect(await screen.findByText('Selected (1/5)')).toBeOnTheScreen();
    await fireEvent.press(screen.getByText('Save'));

    // Back on SettingsHome — these link labels are unique here, unlike
    // "Settings" (which is also the tab-bar button and header title
    // simultaneously once this screen is mounted).
    await fireEvent.press(await screen.findByText('Food preferences'));
    expect(await screen.findByText('Dietary pattern')).toBeOnTheScreen();
    await fireEvent.press(screen.getByText('Save'));

    await fireEvent.press(await screen.findByText('Notifications'));
    expect(await screen.findByText('Pick a day and time for the weekly reminder to continue.')).toBeOnTheScreen();
  });

  it('gates Settings -> Conditions behind Health Data Collection Consent until explicitly granted', async () => {
    mockedGetUserConditionSelections.mockResolvedValue([{ conditionId: 'ckd' }]);
    mockedGetHealthDataConsentStatus.mockResolvedValueOnce({ granted: false, consentVersion: null, grantedAt: null });
    await render(<RootNavigator />);
    await screen.findByText(/Ready to plan the week ahead/);

    await fireEvent.press(screen.getByText('Settings'));
    await fireEvent.press(await screen.findByText('Conditions'));

    // Gated — the real ConditionPicker content must not appear yet.
    expect(await screen.findByText('Health Information Privacy')).toBeOnTheScreen();
    expect(screen.queryByText('Selected (1/5)')).toBeNull();

    mockedGetHealthDataConsentStatus.mockResolvedValue({
      granted: true,
      consentVersion: '1',
      grantedAt: new Date(),
    });
    await fireEvent.press(screen.getByText('I Consent'));

    expect(mockedGrantHealthDataConsent).toHaveBeenCalledTimes(1);
    expect(await screen.findByText('Selected (1/5)')).toBeOnTheScreen();
  });

  it('navigates Settings tab -> HSA/FSA letter (Phase 10), showing the real template with active conditions', async () => {
    mockedGetActiveConditionIds.mockResolvedValue(['hypertension']);
    await render(<RootNavigator />);
    await screen.findByText(/Ready to plan the week ahead/);

    await fireEvent.press(screen.getByText('Settings'));
    await fireEvent.press(await screen.findByText('HSA/FSA letter'));

    expect(await screen.findByText(/LETTER OF MEDICAL NECESSITY/)).toBeOnTheScreen();
    expect(screen.getByText(/Hypertension \(High Blood Pressure\)/)).toBeOnTheScreen();
  });

  it('fills a Planner slot via the suggestion sheet, then shows it filled back on the grid (Phase 11)', async () => {
    mockSuggest.mockResolvedValue([{ recipeId: 'overnight-oats-berries-walnuts', reason: 'A quick, easy breakfast.' }]);
    const today = getPlannerWeekDates()[0];
    await render(<RootNavigator />);
    await screen.findByText(/Ready to plan the week ahead/);

    await fireEvent.press(screen.getByText('+ Add breakfast'));
    expect(await screen.findByText('Overnight Oats with Berries & Walnuts')).toBeOnTheScreen();

    // Once picked, the grid's next focus-triggered refetch needs to see the newly-filled slot.
    mockedGetPlannedMealsForDates.mockResolvedValue([
      { id: 'p1', plannedDate: today, mealSlot: 'breakfast', recipeId: 'overnight-oats-berries-walnuts' },
    ]);
    await fireEvent.press(screen.getByText('Overnight Oats with Berries & Walnuts'));

    expect(mockedSetPlannedMeal).toHaveBeenCalledWith({}, today, 'breakfast', 'overnight-oats-berries-walnuts');
    // Back on the grid (the sheet modal is popped via goBack) showing the filled slot.
    expect(await screen.findByText('Overnight Oats with Berries & Walnuts')).toBeOnTheScreen();
    expect(screen.queryByText(/Ready to plan the week ahead/)).toBeNull();
  });

  it('navigates to Recipe Detail from a filled Planner slot, showing real recipe content', async () => {
    const today = getPlannerWeekDates()[0];
    mockedGetPlannedMealsForDates.mockResolvedValue([
      { id: 'p1', plannedDate: today, mealSlot: 'dinner', recipeId: 'grilled-salmon-quinoa-bowl' },
    ]);
    await render(<RootNavigator />);

    await fireEvent.press(await screen.findByText('Grilled Salmon & Quinoa Bowl'));
    expect(await screen.findByText(/Grilled salmon/)).toBeOnTheScreen();
    // No active conditions (mocked to []) -> the empty state, not a crash.
    expect(await screen.findByText(/Add your conditions in Settings/)).toBeOnTheScreen();
  });

  it('adds a recipe to plan from Recipe Detail via "+ Add to plan" (Phase 12 follow-up)', async () => {
    const today = getPlannerWeekDates()[0];
    mockedGetPlannedMealsForDates.mockResolvedValue([
      { id: 'p1', plannedDate: today, mealSlot: 'dinner', recipeId: 'grilled-salmon-quinoa-bowl' },
    ]);
    await render(<RootNavigator />);

    await fireEvent.press(await screen.findByText('Grilled Salmon & Quinoa Bowl'));
    await screen.findByText(/Grilled salmon/);

    await fireEvent.press(screen.getByText('+ Add to plan'));

    const tomorrowDate = new Date(getPlannerWeekDates()[1] + 'T00:00:00');
    const tomorrowLabel = `${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][tomorrowDate.getDay()]} ${tomorrowDate.getDate()}`;
    await fireEvent.press(await screen.findByText(tomorrowLabel));

    expect(mockedSetPlannedMeal).toHaveBeenCalledWith({}, getPlannerWeekDates()[1], 'dinner', 'grilled-salmon-quinoa-bowl');
    // Confirms the slot (owner-reported gap, fixed/lengthened 2026-07-28) —
    // dismissed via "Done" rather than waiting out the 5s auto-navigate
    // (that hold's own timing is covered by AddToPlanScreen.test.tsx).
    // Popped back to Recipe Detail, not stuck on AddToPlan.
    expect(await screen.findByText('Added to your plan')).toBeOnTheScreen();
    await fireEvent.press(screen.getByText('Done'));
    expect(await screen.findByText(/Grilled salmon/)).toBeOnTheScreen();
  });

  it('browses from Cookbook -> RecipeList -> RecipeDetail (Phase 4 nested stack)', async () => {
    await render(<RootNavigator />);
    await screen.findByText(/Ready to plan the week ahead/);

    await fireEvent.press(screen.getByText('Cookbook'));
    await screen.findByText(/No favorites yet/);

    await fireEvent.press(screen.getByText('Browse recipes'));
    const searchInput = await screen.findByLabelText('Search recipes');

    await fireEvent.changeText(searchInput, 'Turkey Chili');
    await fireEvent.press(await screen.findByText('Turkey Chili'));

    expect(await screen.findByText(/Ground turkey chili/)).toBeOnTheScreen();
  });

  it('adds to plan from RecipeList (nested Cookbook -> RecipeList -> AddToPlan, .navigate crossing navigator boundaries)', async () => {
    const today = getPlannerWeekDates()[0];
    await render(<RootNavigator />);
    await screen.findByText(/Ready to plan the week ahead/);

    await fireEvent.press(screen.getByText('Cookbook'));
    await screen.findByText(/No favorites yet/);
    await fireEvent.press(screen.getByText('Browse recipes'));

    const searchInput = await screen.findByLabelText('Search recipes');
    await fireEvent.changeText(searchInput, 'Turkey Chili');
    await screen.findByText('Turkey Chili');

    await fireEvent.press(screen.getByText('+ Add to plan'));
    // Real AddToPlanScreen content, not a mocked navigate call — confirms
    // the cross-navigator .navigate('AddToPlan', ...) bubble actually works.
    expect(await screen.findByText('Pick a day for dinner')).toBeOnTheScreen();

    const todayDate = new Date(today + 'T00:00:00');
    const todayLabel = `${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][todayDate.getDay()]} ${todayDate.getDate()}`;
    await fireEvent.press(await screen.findByText(todayLabel));

    expect(mockedSetPlannedMeal).toHaveBeenCalledWith({}, today, 'dinner', 'turkey-chili');
    // Confirms the slot (owner-reported gap, fixed/lengthened 2026-07-28) —
    // dismissed via "Done" rather than waiting out the 5s auto-navigate
    // (that hold's own timing is covered by AddToPlanScreen.test.tsx).
    // Popped back to RecipeList, still showing the search result.
    expect(await screen.findByText('Added to your plan')).toBeOnTheScreen();
    await fireEvent.press(screen.getByText('Done'));
    expect(await screen.findByText('Turkey Chili')).toBeOnTheScreen();
  });

  it('opens the meal-suggestion chat modal from Cookbook (Phase 8, root-level overlay like Recipe Detail)', async () => {
    mockSuggest.mockResolvedValue([{ recipeId: 'turkey-chili', reason: 'A hearty, filling dinner.' }]);
    await render(<RootNavigator />);
    await screen.findByText(/Ready to plan the week ahead/);

    await fireEvent.press(screen.getByText('Cookbook'));
    await screen.findByText(/No favorites yet/);

    await fireEvent.press(screen.getByText('Ask for a suggestion'));
    const queryInput = await screen.findByPlaceholderText('What are you in the mood for?');

    await fireEvent.changeText(queryInput, 'something hearty for dinner');
    await fireEvent.press(screen.getByText('Ask'));

    expect(await screen.findByText('Turkey Chili')).toBeOnTheScreen();
    expect(screen.getByText('A hearty, filling dinner.')).toBeOnTheScreen();
  });

  it('logs a manual food entry from Tracker -> Add Entry (Phase 5), root-level overlay like Recipe Detail', async () => {
    await render(<RootNavigator />);
    await screen.findByText(/Ready to plan the week ahead/);

    await fireEvent.press(screen.getByText('Tracker'));
    await screen.findByText(/Nothing logged yet today/);

    await fireEvent.press(screen.getByText('+ Add entry'));
    const searchInput = await screen.findByLabelText('Search foods');
    await fireEvent.changeText(searchInput, 'Banana');
    await fireEvent.press(await screen.findByText('Banana, 1 medium'));

    expect(await screen.findByText('Log entry')).toBeOnTheScreen();
    await fireEvent.press(screen.getByText('Log entry'));

    expect(mockedLogManualFoodEntry).toHaveBeenCalledWith(
      {},
      expect.objectContaining({ foodName: 'Banana, 1 medium', mealSlot: 'breakfast', portionScale: 1 })
    );
    // navigation.goBack() lands us back on the Tracker tab.
    expect(await screen.findByText("Today's meals")).toBeOnTheScreen();
  });

  it('fills a slot via "Plan my week" rapid-fire mode, then shows it back on the grid (Phase 12)', async () => {
    const today = getPlannerWeekDates()[0];
    await render(<RootNavigator />);
    await screen.findByText(/Ready to plan the week ahead/);

    await fireEvent.press(screen.getByText('Plan my week'));
    expect(await screen.findByText('Overnight Oats with Berries & Walnuts')).toBeOnTheScreen();

    // Once accepted, the grid's next focus-triggered refetch needs to see the newly-filled slot.
    mockedGetPlannedMealsForDates.mockResolvedValue([
      { id: 'p1', plannedDate: today, mealSlot: 'breakfast', recipeId: 'overnight-oats-berries-walnuts' },
    ]);
    await fireEvent.press(screen.getByText('Accept'));

    expect(mockedSetPlannedMeal).toHaveBeenCalledWith({}, today, 'breakfast', 'overnight-oats-berries-walnuts');

    await fireEvent.press(screen.getByText('Exit'));
    expect(await screen.findByText('Overnight Oats with Berries & Walnuts')).toBeOnTheScreen();
    expect(screen.queryByText(/Ready to plan the week ahead/)).toBeNull();
  });

  it('checks a shopping-list item, then clears it (Phase 12)', async () => {
    const today = getPlannerWeekDates()[0];
    mockedGetPlannedMealsForDates.mockResolvedValue([
      { id: 'p1', plannedDate: today, mealSlot: 'dinner', recipeId: 'grilled-salmon-quinoa-bowl' },
    ]);
    await render(<RootNavigator />);
    await screen.findByText('Grilled Salmon & Quinoa Bowl');

    await fireEvent.press(screen.getByText('Shopping list'));
    expect(await screen.findByText('1 whole lemon')).toBeOnTheScreen();

    await fireEvent.press(screen.getByLabelText('Check lemon'));
    expect(mockedSetItemChecked).toHaveBeenCalledWith({}, 'lemon|whole', true);

    await fireEvent.press(screen.getByText('Clear checked items'));
    expect(mockedClearAllChecks).toHaveBeenCalledWith({});
  });

  it('adds a suggested recipe to an upcoming slot via "Add to plan", then Close returns to Main (Phase 12 follow-up)', async () => {
    mockSuggest.mockResolvedValue([{ recipeId: 'turkey-chili', reason: 'A hearty, filling dinner.' }]);
    const today = getPlannerWeekDates()[0];
    await render(<RootNavigator />);
    await screen.findByText(/Ready to plan the week ahead/);

    await fireEvent.press(screen.getByText('Cookbook'));
    await screen.findByText(/No favorites yet/);
    await fireEvent.press(screen.getByText('Ask for a suggestion'));

    const queryInput = await screen.findByPlaceholderText('What are you in the mood for?');
    await fireEvent.changeText(queryInput, 'something hearty for dinner');
    await fireEvent.press(screen.getByText('Ask'));
    await screen.findByText('Turkey Chili');

    await fireEvent.press(screen.getByText('+ Add to plan'));

    const todayDate = new Date(today + 'T00:00:00');
    const todayLabel = `${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][todayDate.getDay()]} ${todayDate.getDate()}`;
    await fireEvent.press(await screen.findByText(todayLabel));

    expect(mockedSetPlannedMeal).toHaveBeenCalledWith({}, today, 'dinner', 'turkey-chili');
    // Confirms the slot (owner-reported gap, fixed/lengthened 2026-07-28) —
    // dismissed via "Done" rather than waiting out the 5s auto-navigate
    // (that hold's own timing is covered by AddToPlanScreen.test.tsx).
    // Popped back to the suggestion results, not stuck on AddToPlan or
    // reloading the LLM call.
    expect(await screen.findByText('Added to your plan')).toBeOnTheScreen();
    await fireEvent.press(screen.getByText('Done'));
    expect(await screen.findByText('Turkey Chili')).toBeOnTheScreen();
    expect(mockSuggest).toHaveBeenCalledTimes(1);

    await fireEvent.press(screen.getByText('Close'));
    // Back on Main, specifically still on Cookbook (not reset to Planner) —
    // the suggestion chat/AddToPlan stack is fully gone via popToTop, which
    // discards routes pushed after Main without touching Main's own nested
    // tab state, unlike navigate('Main') which would reset to Planner.
    expect(await screen.findByText(/No favorites yet/)).toBeOnTheScreen();
    expect(screen.queryByText(/Ready to plan the week ahead/)).toBeNull();
    expect(screen.queryByText('Turkey Chili')).toBeNull();
  });
});
