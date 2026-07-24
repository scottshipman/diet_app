import { render, screen, fireEvent } from '@testing-library/react-native';
import PlannerScreen from '../PlannerScreen';
import { getPlannerWeekDates } from '../../../../data/plannedMeals';

/**
 * Same pattern as TrackerScreen.test.tsx — `useFocusEffect` mocked down to
 * a plain `useEffect` for this standalone single-screen test.
 * `getPlannerWeekDates` (pure date math) is left real; only the
 * DB-touching functions are mocked, same partial-mock convention as
 * foodLog's getTodayRange/getRollingWeekRange.
 */
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useFocusEffect: (effect: () => void) => require('react').useEffect(effect, [effect]),
}));
jest.mock('../../../../data', () => ({ database: {} }));
jest.mock('../../../../data/activeConditions');
jest.mock('../../../../data/plannedMeals', () => ({
  ...jest.requireActual('../../../../data/plannedMeals'),
  getPlannedMealsForDates: jest.fn(),
  clearPlannedMeal: jest.fn(),
}));
jest.mock('../../../../data/foodLog', () => ({
  ...jest.requireActual('../../../../data/foodLog'),
  getFoodLogEntriesInRange: jest.fn(),
}));

import { getActiveConditionIds } from '../../../../data/activeConditions';
import { clearPlannedMeal, getPlannedMealsForDates } from '../../../../data/plannedMeals';
import { getFoodLogEntriesInRange } from '../../../../data/foodLog';

const mockedGetActiveConditionIds = getActiveConditionIds as jest.Mock;
const mockedGetPlannedMealsForDates = getPlannedMealsForDates as jest.Mock;
const mockedClearPlannedMeal = clearPlannedMeal as jest.Mock;
const mockedGetFoodLogEntriesInRange = getFoodLogEntriesInRange as jest.Mock;

const mockNavigate = jest.fn();

function renderScreen() {
  return render(<PlannerScreen navigation={{ navigate: mockNavigate } as never} route={{} as never} />);
}

describe('PlannerScreen', () => {
  const today = getPlannerWeekDates()[0];

  beforeEach(() => {
    mockedGetActiveConditionIds.mockReset();
    mockedGetPlannedMealsForDates.mockReset();
    mockedClearPlannedMeal.mockReset();
    mockedGetActiveConditionIds.mockResolvedValue([]);
    mockedGetPlannedMealsForDates.mockResolvedValue([]);
    mockedClearPlannedMeal.mockResolvedValue(undefined);
    mockedGetFoodLogEntriesInRange.mockResolvedValue([]);
    mockNavigate.mockClear();
  });

  it('shows the empty-week banner and all 4 empty slots when nothing is planned', async () => {
    await renderScreen();

    expect(await screen.findByText(/Ready to plan the week ahead/)).toBeOnTheScreen();
    expect(screen.getByText('+ Add breakfast')).toBeOnTheScreen();
    expect(screen.getByText('+ Add lunch')).toBeOnTheScreen();
    expect(screen.getByText('+ Add dinner')).toBeOnTheScreen();
    expect(screen.getByText('+ Add snack')).toBeOnTheScreen();
  });

  it('opens the suggestion sheet for the selected day/slot when an empty slot is tapped', async () => {
    await renderScreen();
    await screen.findByText('+ Add breakfast');

    await fireEvent.press(screen.getByText('+ Add breakfast'));

    expect(mockNavigate).toHaveBeenCalledWith('PlannerSuggestionSheet', { plannedDate: today, mealSlot: 'breakfast' });
  });

  it('shows a filled slot with its recipe name and no empty-week banner', async () => {
    mockedGetPlannedMealsForDates.mockResolvedValue([
      { id: 'p1', plannedDate: today, mealSlot: 'dinner', recipeId: 'turkey-chili' },
    ]);

    await renderScreen();

    expect(await screen.findByText('Turkey Chili')).toBeOnTheScreen();
    expect(screen.queryByText(/Ready to plan the week ahead/)).toBeNull();
    expect(screen.getByText('+ Add breakfast')).toBeOnTheScreen();
  });

  it('shows a condition-fit pill on a filled slot when a condition is active', async () => {
    mockedGetActiveConditionIds.mockResolvedValue(['hypertension']);
    mockedGetPlannedMealsForDates.mockResolvedValue([
      { id: 'p1', plannedDate: today, mealSlot: 'dinner', recipeId: 'grilled-salmon-quinoa-bowl' },
    ]);

    await renderScreen();

    expect(await screen.findByText('Fits')).toBeOnTheScreen();
  });

  it('navigates to RecipeDetail when a filled slot is tapped', async () => {
    mockedGetPlannedMealsForDates.mockResolvedValue([
      { id: 'p1', plannedDate: today, mealSlot: 'dinner', recipeId: 'turkey-chili' },
    ]);

    await renderScreen();
    await fireEvent.press(await screen.findByText('Turkey Chili'));

    expect(mockNavigate).toHaveBeenCalledWith('RecipeDetail', { recipeId: 'turkey-chili' });
  });

  it('clears a filled slot via Remove', async () => {
    mockedGetPlannedMealsForDates.mockResolvedValue([
      { id: 'p1', plannedDate: today, mealSlot: 'dinner', recipeId: 'turkey-chili' },
    ]);

    await renderScreen();
    await screen.findByText('Turkey Chili');
    await fireEvent.press(screen.getByText('Remove'));

    expect(mockedClearPlannedMeal).toHaveBeenCalledWith({}, today, 'dinner');
  });

  it('shows a "Tracked" badge instead of Remove when today\'s planned recipe has already been logged', async () => {
    mockedGetPlannedMealsForDates.mockResolvedValue([
      { id: 'p1', plannedDate: today, mealSlot: 'dinner', recipeId: 'turkey-chili' },
    ]);
    mockedGetFoodLogEntriesInRange.mockResolvedValue([
      { id: 'log1', loggedAt: new Date(), mealSlot: 'dinner', source: 'recipe', recipeId: 'turkey-chili', description: 'Turkey Chili', portionScale: 1, profile: {} },
    ]);

    await renderScreen();
    await screen.findByText('Turkey Chili');

    expect(screen.getByText('✓ Tracked')).toBeOnTheScreen();
    expect(screen.queryByText('Remove')).toBeNull();
  });

  it('still shows Remove for a planned recipe that has not been logged yet', async () => {
    mockedGetPlannedMealsForDates.mockResolvedValue([
      { id: 'p1', plannedDate: today, mealSlot: 'dinner', recipeId: 'turkey-chili' },
    ]);
    mockedGetFoodLogEntriesInRange.mockResolvedValue([]);

    await renderScreen();
    await screen.findByText('Turkey Chili');

    expect(screen.getByText('Remove')).toBeOnTheScreen();
    expect(screen.queryByText('✓ Tracked')).toBeNull();
  });

  it('does not mark a future day\'s planned recipe as tracked even if the same recipe was logged today', async () => {
    const weekDates = getPlannerWeekDates();
    mockedGetPlannedMealsForDates.mockResolvedValue([
      { id: 'p1', plannedDate: weekDates[1], mealSlot: 'dinner', recipeId: 'turkey-chili' },
    ]);
    mockedGetFoodLogEntriesInRange.mockResolvedValue([
      { id: 'log1', loggedAt: new Date(), mealSlot: 'dinner', source: 'recipe', recipeId: 'turkey-chili', description: 'Turkey Chili', portionScale: 1, profile: {} },
    ]);

    await renderScreen();
    const tomorrow = new Date(weekDates[1] + 'T00:00:00');
    const label = `${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][tomorrow.getDay()]} ${tomorrow.getDate()}`;
    await fireEvent.press(screen.getByLabelText(label));

    expect(await screen.findByText('Turkey Chili')).toBeOnTheScreen();
    expect(screen.getByText('Remove')).toBeOnTheScreen();
    expect(screen.queryByText('✓ Tracked')).toBeNull();
  });

  it('switching to a different day shows that day\'s own slots', async () => {
    const weekDates = getPlannerWeekDates();
    mockedGetPlannedMealsForDates.mockResolvedValue([
      { id: 'p1', plannedDate: weekDates[1], mealSlot: 'lunch', recipeId: 'turkey-chili' },
    ]);

    await renderScreen();
    await screen.findByText('+ Add breakfast');
    // Today's own lunch slot is still empty — the entry belongs to tomorrow.
    expect(screen.getByText('+ Add lunch')).toBeOnTheScreen();

    const tomorrow = new Date(weekDates[1] + 'T00:00:00');
    const label = `${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][tomorrow.getDay()]} ${tomorrow.getDate()}`;
    await fireEvent.press(screen.getByLabelText(label));

    expect(await screen.findByText('Turkey Chili')).toBeOnTheScreen();
  });

  it('always shows "Plan my week" and navigates to PlanMyWeek', async () => {
    await renderScreen();

    expect(await screen.findByText('Plan my week')).toBeOnTheScreen();
    await fireEvent.press(screen.getByText('Plan my week'));

    expect(mockNavigate).toHaveBeenCalledWith('PlanMyWeek');
  });

  it('hides "Shopping list" when nothing is planned for the week', async () => {
    await renderScreen();
    await screen.findByText('+ Add breakfast');

    expect(screen.queryByText('Shopping list')).toBeNull();
  });

  it('shows "Shopping list" and navigates to ShoppingList once a slot is filled', async () => {
    mockedGetPlannedMealsForDates.mockResolvedValue([
      { id: 'p1', plannedDate: today, mealSlot: 'dinner', recipeId: 'turkey-chili' },
    ]);

    await renderScreen();
    await screen.findByText('Turkey Chili');

    expect(screen.getByText('Shopping list')).toBeOnTheScreen();
    await fireEvent.press(screen.getByText('Shopping list'));

    expect(mockNavigate).toHaveBeenCalledWith('ShoppingList');
  });

  it('does not show the nutrition forecast panel when the selected day has no planned slots', async () => {
    await renderScreen();

    expect(await screen.findByText('+ Add breakfast')).toBeOnTheScreen();
    expect(screen.queryByText('Nutrition forecast')).toBeNull();
  });

  it('shows the nutrition forecast panel, with a condition-fit pill, once the day has a planned slot', async () => {
    mockedGetActiveConditionIds.mockResolvedValue(['hypertension']);
    mockedGetPlannedMealsForDates.mockResolvedValue([
      { id: 'p1', plannedDate: today, mealSlot: 'dinner', recipeId: 'grilled-salmon-quinoa-bowl' },
    ]);

    await renderScreen();
    await screen.findByText('Grilled Salmon & Quinoa Bowl');

    expect(screen.getByText('Nutrition forecast')).toBeOnTheScreen();
    expect(screen.getByText('Vitamins & minerals')).toBeOnTheScreen();
    expect(screen.getByText(/Hypertension \(High Blood Pressure\): Fits/)).toBeOnTheScreen();
  });

  it('drops the forecast panel again after switching to an empty day', async () => {
    const weekDates = getPlannerWeekDates();
    mockedGetPlannedMealsForDates.mockResolvedValue([
      { id: 'p1', plannedDate: today, mealSlot: 'dinner', recipeId: 'turkey-chili' },
    ]);

    await renderScreen();
    await screen.findByText('Turkey Chili');
    expect(screen.getByText('Nutrition forecast')).toBeOnTheScreen();

    const tomorrow = new Date(weekDates[1] + 'T00:00:00');
    const label = `${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][tomorrow.getDay()]} ${tomorrow.getDate()}`;
    await fireEvent.press(screen.getByLabelText(label));

    expect(await screen.findByText('+ Add lunch')).toBeOnTheScreen();
    expect(screen.queryByText('Nutrition forecast')).toBeNull();
  });
});
