import { render, screen, fireEvent } from '@testing-library/react-native';
import PlanMyWeekScreen from '../PlanMyWeekScreen';
import { getPlannerWeekDates } from '../../../../data/plannedMeals';

/**
 * Same mocking convention as PlannerSuggestionSheetScreen.test.tsx — real
 * seed data (SeedRecipeProvider unmocked), only the DB-touching data-layer
 * functions mocked. `getPlannerWeekDates`/`getFatigueLookbackStartDate`
 * (pure date math) stay real via the requireActual spread, same partial-
 * mock convention as PlannerScreen.test.tsx.
 *
 * `allRecipes` (the screen's real corpus, hand-authored + ~1,072 ingested
 * MyPlate recipes) is pinned back down to just the 15 hand-authored ones
 * for this file — several tests below depend on that corpus's exact,
 * well-known composition (e.g. "snack has zero candidates"), which the
 * much larger real corpus no longer satisfies.
 */
jest.mock('../../../../providers/mock/allRecipes', () => ({
  ALL_RECIPES: jest.requireActual('../../../../providers/mock/recipes').SEED_RECIPES,
}));
jest.mock('../../../../data', () => ({ database: {} }));
jest.mock('../../../../data/activeConditions');
jest.mock('../../../../data/foodPreferences');
jest.mock('../../../../data/favoriteRecipes');
jest.mock('../../../../data/plannedMeals', () => ({
  ...jest.requireActual('../../../../data/plannedMeals'),
  getPlannedMealsForDates: jest.fn(),
  getPlannedMealsSince: jest.fn(),
  setPlannedMeal: jest.fn(),
}));

import { getActiveConditionIds } from '../../../../data/activeConditions';
import { getFoodPreferences } from '../../../../data/foodPreferences';
import { getFavoriteRecipeIds } from '../../../../data/favoriteRecipes';
import { getPlannedMealsForDates, getPlannedMealsSince, setPlannedMeal } from '../../../../data/plannedMeals';

const mockedGetActiveConditionIds = getActiveConditionIds as jest.Mock;
const mockedGetFoodPreferences = getFoodPreferences as jest.Mock;
const mockedGetFavoriteRecipeIds = getFavoriteRecipeIds as jest.Mock;
const mockedGetPlannedMealsForDates = getPlannedMealsForDates as jest.Mock;
const mockedGetPlannedMealsSince = getPlannedMealsSince as jest.Mock;
const mockedSetPlannedMeal = setPlannedMeal as jest.Mock;

const mockGoBack = jest.fn();
const MEAL_SLOTS = ['breakfast', 'lunch', 'dinner', 'snack'];

function allSlotsFilledExcept(target?: { plannedDate: string; mealSlot: string }) {
  const dates = getPlannerWeekDates();
  const entries: { id: string; plannedDate: string; mealSlot: string; recipeId: string }[] = [];
  let i = 0;
  for (const date of dates) {
    for (const slot of MEAL_SLOTS) {
      if (target && date === target.plannedDate && slot === target.mealSlot) {
        continue;
      }
      entries.push({ id: `p${i++}`, plannedDate: date, mealSlot: slot, recipeId: 'turkey-chili' });
    }
  }
  return entries;
}

function renderScreen() {
  return render(<PlanMyWeekScreen navigation={{ goBack: mockGoBack } as never} route={{} as never} />);
}

describe('PlanMyWeekScreen', () => {
  beforeEach(() => {
    mockedGetActiveConditionIds.mockReset();
    mockedGetFoodPreferences.mockReset();
    mockedGetFavoriteRecipeIds.mockReset();
    mockedGetPlannedMealsForDates.mockReset();
    mockedGetPlannedMealsSince.mockReset();
    mockedSetPlannedMeal.mockReset();
    mockGoBack.mockClear();

    mockedGetActiveConditionIds.mockResolvedValue([]);
    mockedGetFoodPreferences.mockResolvedValue(null);
    mockedGetFavoriteRecipeIds.mockResolvedValue(new Set());
    mockedGetPlannedMealsForDates.mockResolvedValue([]);
    mockedGetPlannedMealsSince.mockResolvedValue([]);
    mockedSetPlannedMeal.mockResolvedValue(undefined);
  });

  it('shows the top-ranked candidate and Accept/Skip for the first empty slot', async () => {
    await renderScreen();

    expect(await screen.findByText('Overnight Oats with Berries & Walnuts')).toBeOnTheScreen();
    expect(screen.getByText('Slot 1 of 28')).toBeOnTheScreen();
    expect(screen.getByText('Accept')).toBeOnTheScreen();
    expect(screen.getByText('Skip')).toBeOnTheScreen();
  });

  it('Accept writes the top pick via setPlannedMeal and advances to the next slot', async () => {
    await renderScreen();
    const today = getPlannerWeekDates()[0];
    await screen.findByText('Overnight Oats with Berries & Walnuts');

    await fireEvent.press(screen.getByText('Accept'));

    expect(mockedSetPlannedMeal).toHaveBeenCalledWith({}, today, 'breakfast', 'overnight-oats-berries-walnuts');
    expect(await screen.findByText('Slot 2 of 28')).toBeOnTheScreen();
  });

  it('Skip advances to the next slot without writing anything', async () => {
    await renderScreen();
    await screen.findByText('Overnight Oats with Berries & Walnuts');

    await fireEvent.press(screen.getByText('Skip'));

    expect(mockedSetPlannedMeal).not.toHaveBeenCalled();
    expect(await screen.findByText('Slot 2 of 28')).toBeOnTheScreen();
  });

  it('Exit calls goBack immediately, mid-queue', async () => {
    await renderScreen();
    await screen.findByText('Overnight Oats with Berries & Walnuts');

    await fireEvent.press(screen.getByText('Exit'));

    expect(mockGoBack).toHaveBeenCalled();
  });

  it('shows the nothing_to_plan state when every slot is already filled', async () => {
    mockedGetPlannedMealsForDates.mockResolvedValue(allSlotsFilledExcept());

    await renderScreen();

    expect(await screen.findByText(/Every slot this week is already planned/)).toBeOnTheScreen();
    expect(screen.queryByText('Accept')).toBeNull();
  });

  it('reaches the done summary after the last (only) slot, with correct accepted/skipped counts', async () => {
    const today = getPlannerWeekDates()[0];
    mockedGetPlannedMealsForDates.mockResolvedValue(allSlotsFilledExcept({ plannedDate: today, mealSlot: 'breakfast' }));

    await renderScreen();
    await screen.findByText('Slot 1 of 1');

    await fireEvent.press(screen.getByText('Accept'));

    expect(await screen.findByText('All done!')).toBeOnTheScreen();
    expect(screen.getByText('1 of 1 slot filled.')).toBeOnTheScreen();
  });

  it('a no-candidate meal type (snack — the seed corpus has none) is Skip-only', async () => {
    await renderScreen();
    await screen.findByText('Overnight Oats with Berries & Walnuts');

    // Queue order is date-major/slot-minor: today's breakfast, lunch, dinner, then snack.
    await fireEvent.press(screen.getByText('Skip')); // breakfast -> lunch
    await screen.findByText('Slot 2 of 28');
    await fireEvent.press(screen.getByText('Skip')); // lunch -> dinner
    await screen.findByText('Slot 3 of 28');
    await fireEvent.press(screen.getByText('Skip')); // dinner -> snack
    await screen.findByText('Slot 4 of 28');

    expect(await screen.findByText(/No recipes match your conditions\/preferences for snack/)).toBeOnTheScreen();
    expect(screen.queryByText('Accept')).toBeNull();
    expect(screen.getByText('Skip')).toBeOnTheScreen();
  });

  it('deprioritizes a recipe with recent planned_meals history in favor of one with none', async () => {
    mockedGetPlannedMealsSince.mockResolvedValue(
      Array.from({ length: 10 }, (_, i) => ({
        id: `h${i}`,
        plannedDate: '2020-01-01',
        mealSlot: 'breakfast',
        recipeId: 'overnight-oats-berries-walnuts',
      }))
    );

    await renderScreen();

    // With overnight-oats' weight crushed by 10 recent uses (5/11 ≈ 0.45),
    // the next-ranked breakfast recipe (Greek Yogurt Parfait, weight 4) wins instead.
    expect(await screen.findByText('Greek Yogurt Parfait')).toBeOnTheScreen();
    expect(screen.queryByText('Overnight Oats with Berries & Walnuts')).toBeNull();
  });
});
