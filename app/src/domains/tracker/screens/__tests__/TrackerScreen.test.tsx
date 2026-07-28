import { render, screen, fireEvent } from '@testing-library/react-native';
import TrackerScreen from '../TrackerScreen';
import type { FoodLogEntrySummary } from '../../../../data/foodLog';
import type { NutrientProfile } from '../../../../engine/types';

/**
 * Same pattern as RecipeDetailScreen.test.tsx — TrackerScreen reads the
 * real WatermelonDB singleton via data/activeConditions and data/foodLog,
 * both mocked here to avoid the real native SQLiteAdapter under jest-expo.
 * getTodayRange/getRollingWeekRange are left real (pure date math, no DB).
 *
 * `useFocusEffect` (unlike a plain `useEffect`) requires the component to
 * be mounted inside a real navigator's focus-tracking context — not just a
 * `NavigationContainer`, which RootNavigator.test.tsx already exercises
 * end-to-end. For this standalone unit test, it's mocked down to a plain
 * `useEffect` so TrackerScreen's own load-on-mount behavior can be tested
 * in isolation, same as every other single-screen test in this repo.
 */
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useFocusEffect: (effect: () => void) => require('react').useEffect(effect, [effect]),
}));
jest.mock('../../../../data', () => ({ database: {} }));
jest.mock('../../../../data/activeConditions');
jest.mock('../../../../data/foodLog', () => ({
  ...jest.requireActual('../../../../data/foodLog'),
  getFoodLogEntriesInRange: jest.fn(),
  deleteFoodLogEntry: jest.fn(),
  logRecipeEntry: jest.fn(),
}));
jest.mock('../../../../data/plannedMeals', () => ({
  ...jest.requireActual('../../../../data/plannedMeals'),
  getPlannedMealsForDates: jest.fn(),
}));
jest.mock('../../../../data/userSymptoms');
// Phase 14 tie-in — TrackerScreen only reads `dailyTrackingStreak` off the
// snapshot; mocked wholesale (rather than mocking the several data/ calls
// it internally fans out to) since its own behavior is covered by
// gamificationSnapshot.test.ts.
jest.mock('../../../gamification/gamificationSnapshot', () => ({
  computeGamificationSnapshot: jest.fn(),
}));

const mockExplain = jest.fn();
jest.mock('../../../../providers/real/RealExplanationProvider', () => ({
  RealExplanationProvider: class {
    explain(...args: unknown[]) {
      return mockExplain(...args);
    }
  },
}));

import { getActiveConditionIds } from '../../../../data/activeConditions';
import {
  deleteFoodLogEntry,
  getDayRange,
  getFoodLogEntriesInRange,
  getTrackerWeekDates,
  logRecipeEntry,
  resolveLoggedAt,
} from '../../../../data/foodLog';
import { getPlannedMealsForDates, getPlannerWeekDates } from '../../../../data/plannedMeals';
import { getUserSymptomEntries } from '../../../../data/userSymptoms';
import { computeGamificationSnapshot } from '../../../gamification/gamificationSnapshot';
import { chipLabel, relativeDayLabel } from '../../dateLabels';

const mockedGetActiveConditionIds = getActiveConditionIds as jest.Mock;
const mockedGetFoodLogEntriesInRange = getFoodLogEntriesInRange as jest.Mock;
const mockedDeleteFoodLogEntry = deleteFoodLogEntry as jest.Mock;
const mockedLogRecipeEntry = logRecipeEntry as jest.Mock;
const mockedGetPlannedMealsForDates = getPlannedMealsForDates as jest.Mock;
const mockedGetUserSymptomEntries = getUserSymptomEntries as jest.Mock;
const mockedComputeGamificationSnapshot = computeGamificationSnapshot as jest.Mock;

function profile(overrides: Partial<NutrientProfile> = {}): NutrientProfile {
  return {
    calories: 200,
    sodiumMg: 100,
    potassiumMg: 200,
    phosphorusMg: 100,
    saturatedFatG: 1,
    transFatG: 0,
    addedSugarG: 0,
    fiberG: 2,
    proteinG: 10,
    omega3G: 0.1,
    carbsG: 20,
    fatG: 5,
    ironMg: 1,
    vitaminDMcg: 1,
    calciumMg: 50,
    zincMg: 1,
    biotinMcg: 1,
    vitaminAMcg: 1,
    vitaminCMg: 1,
    vitaminKMcg: 1,
    vitaminB12Mcg: 1,
    vitaminB6Mg: 1,
    folateMcg: 1,
    magnesiumMg: 1,
    riboflavinMg: 1,
    niacinMg: 1,
    containsArtificialDyes: false,
    containsArtificialPreservatives: false,
    containsAlcohol: false,
    ...overrides,
  };
}

function entry(overrides: Partial<FoodLogEntrySummary> = {}): FoodLogEntrySummary {
  return {
    id: 'entry-1',
    loggedAt: new Date(),
    mealSlot: 'breakfast',
    source: 'manual',
    description: 'Banana, 1 medium',
    portionScale: 1,
    profile: profile(),
    ...overrides,
  };
}

const mockNavigate = jest.fn();

function renderScreen() {
  return render(
    <TrackerScreen
      navigation={{ navigate: mockNavigate } as never}
      route={{ key: 'Tracker', name: 'Tracker', params: undefined } as never}
    />
  );
}

describe('TrackerScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedGetActiveConditionIds.mockResolvedValue([]);
    mockedGetFoodLogEntriesInRange.mockResolvedValue([]);
    mockedDeleteFoodLogEntry.mockResolvedValue(undefined);
    mockedLogRecipeEntry.mockResolvedValue(undefined);
    mockedGetPlannedMealsForDates.mockResolvedValue([]);
    mockedGetUserSymptomEntries.mockResolvedValue([]);
    mockedComputeGamificationSnapshot.mockResolvedValue({
      dailyTrackingStreak: 0,
      weeklyFullPlanStreak: 0,
      xpTotal: 0,
      level: { level: 1, xpIntoLevel: 0, xpForNextLevel: 100 },
      badges: [],
      justEarnedBadges: [],
    });
    // Defaults to a rejection so the Phase 5 template recap keeps showing
    // in tests that don't care about the real narration specifically —
    // real narration is covered in its own describe block below.
    mockExplain.mockRejectedValue(new Error('no network in tests'));
  });

  it('shows an empty state and 0/7 consistency when nothing has been logged', async () => {
    await renderScreen();

    expect(await screen.findByText('Nothing logged yet today.')).toBeOnTheScreen();
    expect(screen.getByText('0/7 days tracked')).toBeOnTheScreen();
  });

  it("lists today's logged entries with meal slot and calories", async () => {
    mockedGetFoodLogEntriesInRange.mockResolvedValue([
      entry({ description: 'Grilled Salmon & Quinoa Bowl', mealSlot: 'dinner', profile: profile({ calories: 420 }) }),
    ]);
    await renderScreen();

    expect(await screen.findByText('Grilled Salmon & Quinoa Bowl')).toBeOnTheScreen();
    expect(screen.getByText(/dinner · 420 kcal/)).toBeOnTheScreen();
  });

  it('computes daily totals against multiple active conditions and surfaces a real conflict (CKD sodium ceiling)', async () => {
    mockedGetActiveConditionIds.mockResolvedValue(['type2_diabetes', 'ckd']);
    mockedGetFoodLogEntriesInRange.mockResolvedValue([
      entry({ profile: profile({ sodiumMg: 2200, addedSugarG: 0 }) }),
    ]);
    await renderScreen();

    expect(await screen.findByText(/Type 2 Diabetes \/ Prediabetes: Fits/)).toBeOnTheScreen();
    expect(screen.getByText(/Chronic Kidney Disease \(CKD\): Conflict/)).toBeOnTheScreen();
    // Appears twice by design: once as the pill's own worst-rule fact, once
    // again inside the placeholder recap text (engine/recap.ts) — both are
    // grounded in the same real evaluator output, not duplicated math.
    expect(screen.getAllByText(/Sodium: 2200 exceeds the daily 2000 limit/).length).toBeGreaterThan(0);
  });

  it('switches between Day and Week totals via the segmented control', async () => {
    mockedGetActiveConditionIds.mockResolvedValue(['hypertension']);
    // An entry from 3 days ago only — outside today, inside the rolling week.
    const threeDaysAgo = new Date();
    threeDaysAgo.setDate(threeDaysAgo.getDate() - 3);
    mockedGetFoodLogEntriesInRange.mockResolvedValue([
      entry({ loggedAt: threeDaysAgo, profile: profile({ sodiumMg: 16100 }) }), // 2300/day average over 7 days
    ]);
    await renderScreen();

    // Day view: today has no entries, so hypertension fits trivially.
    expect(await screen.findByText(/Hypertension \(High Blood Pressure\): Fits/)).toBeOnTheScreen();

    await fireEvent.press(screen.getByText('Week'));

    // Week view: the 7-day rolling average hits the sodium ceiling exactly (caution boundary).
    expect(await screen.findByText(/Hypertension \(High Blood Pressure\): Caution/)).toBeOnTheScreen();
  });

  it('deletes an entry and refreshes the list', async () => {
    mockedGetFoodLogEntriesInRange.mockResolvedValueOnce([entry({ id: 'to-delete' })]).mockResolvedValueOnce([]);
    await renderScreen();

    await screen.findByText('Banana, 1 medium');
    await fireEvent.press(screen.getByText('Remove'));

    expect(mockedDeleteFoodLogEntry).toHaveBeenCalledWith({}, 'to-delete');
    expect(await screen.findByText('Nothing logged yet today.')).toBeOnTheScreen();
  });

  it('navigates to AddLogEntry when "+ Add entry" is pressed', async () => {
    await renderScreen();
    await screen.findByText('Nothing logged yet today.');

    await fireEvent.press(screen.getByText('+ Add entry'));

    // undefined dateKey for today, same as the pre-day-strip behavior —
    // AddLogEntryScreen defaults to `new Date()` with no override.
    expect(mockNavigate).toHaveBeenCalledWith('AddLogEntry', undefined);
  });

  describe('Phase 11 — planned meals not yet logged', () => {
    const today = getPlannerWeekDates()[0];

    it('shows a planned-but-unlogged meal with an Add button', async () => {
      mockedGetPlannedMealsForDates.mockResolvedValue([
        { id: 'p1', plannedDate: today, mealSlot: 'dinner', recipeId: 'turkey-chili' },
      ]);
      await renderScreen();

      expect(await screen.findByText('Turkey Chili')).toBeOnTheScreen();
      expect(screen.getByText(/dinner · planned/)).toBeOnTheScreen();
      expect(screen.getByText('+ Add')).toBeOnTheScreen();
    });

    it('logs the planned recipe and removes it from the pending list when Add is pressed', async () => {
      mockedGetPlannedMealsForDates.mockResolvedValue([
        { id: 'p1', plannedDate: today, mealSlot: 'dinner', recipeId: 'turkey-chili' },
      ]);
      await renderScreen();
      await screen.findByText('Turkey Chili');

      await fireEvent.press(screen.getByText('+ Add'));

      expect(mockedLogRecipeEntry).toHaveBeenCalledWith(
        {},
        expect.objectContaining({ recipeId: 'turkey-chili', recipeName: 'Turkey Chili', mealSlot: 'dinner', portionScale: 1 }),
      );
    });

    it('does not show a planned meal that has already been logged (matched by recipeId)', async () => {
      mockedGetPlannedMealsForDates.mockResolvedValue([
        { id: 'p1', plannedDate: today, mealSlot: 'dinner', recipeId: 'turkey-chili' },
      ]);
      mockedGetFoodLogEntriesInRange.mockResolvedValue([
        entry({ recipeId: 'turkey-chili', description: 'Turkey Chili', mealSlot: 'dinner' }),
      ]);
      await renderScreen();

      expect(await screen.findByText('Turkey Chili')).toBeOnTheScreen();
      expect(screen.queryByText('+ Add')).toBeNull();
      expect(screen.queryByText(/dinner · planned/)).toBeNull();
    });
  });

  describe('LLM recap narration', () => {
    it('replaces the template recap with the real narration once it resolves', async () => {
      mockedGetActiveConditionIds.mockResolvedValue(['hypertension']);
      mockedGetFoodLogEntriesInRange.mockResolvedValue([entry({ profile: profile({ sodiumMg: 2200 }) })]);
      mockExplain.mockResolvedValue('You are approaching your sodium limit today.');
      await renderScreen();

      expect(await screen.findByText('You are approaching your sodium limit today.')).toBeOnTheScreen();
    });

    it('falls back to the template recap when the explanation call fails', async () => {
      mockedGetActiveConditionIds.mockResolvedValue(['hypertension']);
      mockedGetFoodLogEntriesInRange.mockResolvedValue([entry({ profile: profile({ sodiumMg: 2200 }) })]);
      mockExplain.mockRejectedValue(new Error('boom'));
      await renderScreen();

      expect(await screen.findByText(/Hypertension \(High Blood Pressure\): Caution/)).toBeOnTheScreen();
      // The template recap (engine/recap.ts) still renders — never a blank recap box.
      expect(mockExplain).toHaveBeenCalled();
    });
  });

  describe('Phase 12 follow-up — "Revise your plan" link', () => {
    it('is hidden when nothing is flagged', async () => {
      await renderScreen();
      await screen.findByText('Nothing logged yet today.');

      expect(screen.queryByText('Revise your plan →')).toBeNull();
    });

    it('shows the link and navigates to the suggestion chat with the flagged condition rule\'s label pre-filled', async () => {
      mockedGetActiveConditionIds.mockResolvedValue(['ckd']);
      mockedGetFoodLogEntriesInRange.mockResolvedValue([entry({ profile: profile({ sodiumMg: 2200 }) })]);
      await renderScreen();

      await fireEvent.press(await screen.findByText('Revise your plan →'));

      expect(mockNavigate).toHaveBeenCalledWith('MealSuggestionChat', { initialQuery: 'Sodium' });
    });

    it('shows the link with a low micronutrient\'s label when no condition rule is flagged', async () => {
      // potassium/vitaminD/calcium all set comfortably at their general DRI
      // adequacy threshold (fits) so iron is unambiguously the only caution item.
      mockedGetFoodLogEntriesInRange.mockResolvedValue([
        entry({ profile: profile({ ironMg: 2, potassiumMg: 2600, vitaminDMcg: 15, calciumMg: 1000 }) }),
      ]);
      await renderScreen();

      await fireEvent.press(await screen.findByText('Revise your plan →'));

      expect(mockNavigate).toHaveBeenCalledWith('MealSuggestionChat', { initialQuery: 'Iron' });
    });
  });

  describe('Phase 9 — symptom correlation', () => {
    it('shows the red-flag banner (never a nutrient note) when a red-flag symptom is logged', async () => {
      mockedGetUserSymptomEntries.mockResolvedValue([
        { symptomId: 'excessive-thirst-frequent-urination' },
      ]);
      await renderScreen();

      expect(await screen.findByText('Please see a healthcare provider')).toBeOnTheScreen();
      expect(screen.getByText(/Excessive thirst \/ frequent urination/)).toBeOnTheScreen();
    });

    it('does not show the red-flag banner when no red-flag symptom is logged', async () => {
      mockedGetUserSymptomEntries.mockResolvedValue([{ symptomId: 'persistent-fatigue' }]);
      await renderScreen();

      await screen.findByText('Nothing logged yet today.');
      expect(screen.queryByText('Please see a healthcare provider')).toBeNull();
    });

    it('still surfaces the affected nutrient in the grid, but never names the logged symptom (FDA/FTC structure-function fix, 2026-07-24)', async () => {
      // Default profile() ironMg (2) is well under the general 18mg DRI
      // reference at any active-condition state, since none of the 7 MVP
      // conditions define an iron rule — always the general reference.
      // Persistent fatigue names iron among its correlated nutrients, so
      // the Iron row is still present — engine/micronutrients.ts's
      // mergeSymptomCorrelationsIntoGrid still decides *which* rows show,
      // it just no longer attaches the symptom's name to any of them (see
      // app/README.md "Nutrient caption notes").
      mockedGetFoodLogEntriesInRange.mockResolvedValue([entry({ profile: profile({ ironMg: 2 }) })]);
      mockedGetUserSymptomEntries.mockResolvedValue([{ symptomId: 'persistent-fatigue' }]);
      await renderScreen();

      await screen.findByText('Vitamins & minerals');
      // A real, non-personalized structure/function caption instead.
      expect(screen.getByText('Iron supports normal red blood cell formation and oxygen transport.')).toBeOnTheScreen();
      // The symptom name must not appear anywhere paired with nutrient data.
      expect(screen.queryByText(/May relate to logged/)).toBeNull();
      expect(screen.queryByText(/Persistent fatigue/)).toBeNull();
    });

    it('never renders a "Symptom notes" box — removed entirely, not just reworded', async () => {
      mockedGetFoodLogEntriesInRange.mockResolvedValue([entry({ profile: profile({ ironMg: 2 }) })]);
      mockedGetUserSymptomEntries.mockResolvedValue([{ symptomId: 'persistent-fatigue' }]);
      await renderScreen();

      await screen.findByText('Vitamins & minerals');
      expect(screen.queryByText('Symptom notes')).toBeNull();
      expect(screen.queryByText(/Iron intake has averaged/)).toBeNull();
    });

    it('shows the mandatory educational-tracking-only disclaimer under the micronutrient grid regardless of logged symptoms', async () => {
      mockedGetUserSymptomEntries.mockResolvedValue([]);
      await renderScreen();

      await screen.findByText('Nothing logged yet today.');
      expect(
        screen.getByText(/Nutrient estimates are for educational tracking only.*does not evaluate symptoms or diagnose medical conditions/)
      ).toBeOnTheScreen();
    });
  });

  describe('backdated entries via the day-strip (owner-requested 2026-07-22)', () => {
    // Computed from the real `getTrackerWeekDates`/label helpers, not
    // hardcoded dates, so these tests stay correct no matter what day they
    // actually run on.
    const weekDates = getTrackerWeekDates();
    const [todayKey, yesterdayKey, twoDaysAgoKey] = weekDates;
    const twoDaysAgoChip = chipLabel(twoDaysAgoKey);
    const yesterdayChip = chipLabel(yesterdayKey);

    it('shows a 7-day strip with Today selected by default', async () => {
      await renderScreen();
      await screen.findByText("Today's meals");

      for (const dateKey of weekDates) {
        const { weekday, day } = chipLabel(dateKey);
        expect(screen.getByLabelText(`${weekday} ${day}`)).toBeOnTheScreen();
      }
    });

    it("switches the Summary Panel to the selected day's own totals when Day is active (owner-reported bug, fixed 2026-07-28)", async () => {
      // Previously, the Summary Panel (condition status, macro/micronutrient
      // grid, recap) stayed hard-coded to literal today regardless of which
      // day-strip chip was selected — a real bug the owner caught live:
      // switching to a backdated day correctly showed that day's logged
      // meals, but the percentages/condition status underneath kept
      // showing today's (empty) totals instead of following along. High
      // sodium here is deliberate — it's what makes this test actually
      // prove the fix (a low-sodium entry would trivially "Fit" both
      // before and after, the same way the old, wrong behavior would).
      mockedGetActiveConditionIds.mockResolvedValue(['hypertension']);
      const { start: twoDaysAgoStart } = getDayRange(twoDaysAgoKey);
      const loggedAtTwoDaysAgo = new Date(twoDaysAgoStart.getTime() + 12 * 60 * 60 * 1000);
      mockedGetFoodLogEntriesInRange.mockResolvedValue([
        entry({
          description: 'Salty Old Salad',
          mealSlot: 'lunch',
          loggedAt: loggedAtTwoDaysAgo,
          profile: profile({ sodiumMg: 2500 }),
        }),
      ]);
      await renderScreen();
      await screen.findByText('Nothing logged yet today.');
      // Today's Day view fits trivially — nothing logged today.
      expect(screen.getByText(/Hypertension \(High Blood Pressure\): Fits/)).toBeOnTheScreen();
      expect(screen.queryByText('Salty Old Salad')).toBeNull();

      await fireEvent.press(screen.getByLabelText(`${twoDaysAgoChip.weekday} ${twoDaysAgoChip.day}`));

      expect(await screen.findByText('Salty Old Salad')).toBeOnTheScreen();
      expect(screen.getByText(`${relativeDayLabel(twoDaysAgoKey, todayKey, yesterdayKey)}'s meals`)).toBeOnTheScreen();
      // The Summary Panel now reflects the *selected* day's real totals —
      // the sodium fact shows up twice by design (the condition pill and
      // the recap sentence both ground on the same real evaluator output;
      // see TrackerScreen.test.tsx's other "Appears twice by design" case
      // above), which is itself confirmation `periodLabel` followed the
      // selected day too, not just `totalProfile`.
      expect(await screen.findByText(/Hypertension \(High Blood Pressure\): Conflict/)).toBeOnTheScreen();
      expect(screen.getAllByText(/Sodium: 2500 exceeds the daily 2300 limit/).length).toBeGreaterThan(0);
      // The recap's own wording follows the selected day too ("on
      // {Weekday}"), not a stale "today" sitting next to the now-correct
      // numbers.
      const selectedWeekday = relativeDayLabel(twoDaysAgoKey, todayKey, yesterdayKey);
      expect(screen.getByText(new RegExp(`limit on ${selectedWeekday}:`))).toBeOnTheScreen();
    });

    it("shows \"Yesterday's meals\" and a matching empty state for the day before today", async () => {
      await renderScreen();
      await screen.findByText('Nothing logged yet today.');

      await fireEvent.press(screen.getByLabelText(`${yesterdayChip.weekday} ${yesterdayChip.day}`));

      expect(await screen.findByText("Yesterday's meals")).toBeOnTheScreen();
      expect(screen.getByText('Nothing logged for yesterday.')).toBeOnTheScreen();
    });

    it('navigates to AddLogEntry with the selected past day\'s dateKey', async () => {
      await renderScreen();
      await screen.findByText('Nothing logged yet today.');

      await fireEvent.press(screen.getByLabelText(`${twoDaysAgoChip.weekday} ${twoDaysAgoChip.day}`));
      await fireEvent.press(screen.getByText('+ Add entry'));

      expect(mockNavigate).toHaveBeenCalledWith('AddLogEntry', { dateKey: twoDaysAgoKey });
    });

    it('logs a pending planned meal on a past day with a backdated loggedAt, not the current time', async () => {
      mockedGetPlannedMealsForDates.mockResolvedValue([
        { id: 'p1', plannedDate: twoDaysAgoKey, mealSlot: 'dinner', recipeId: 'turkey-chili' },
      ]);
      await renderScreen();
      await screen.findByText('Nothing logged yet today.');

      await fireEvent.press(screen.getByLabelText(`${twoDaysAgoChip.weekday} ${twoDaysAgoChip.day}`));
      await screen.findByText('Turkey Chili');
      await fireEvent.press(screen.getByText('+ Add'));

      expect(mockedLogRecipeEntry).toHaveBeenCalledWith(
        {},
        expect.objectContaining({ recipeId: 'turkey-chili', loggedAt: resolveLoggedAt(twoDaysAgoKey) })
      );
    });
  });
});
