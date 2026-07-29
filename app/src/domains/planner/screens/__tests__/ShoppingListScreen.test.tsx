import { render, screen, fireEvent } from '@testing-library/react-native';
import ShoppingListScreen from '../ShoppingListScreen';

/**
 * Same jest-expo WatermelonDB-mocking need as other planner screen tests
 * — `useFocusEffect` mocked down to a plain `useEffect`, real seed data
 * (SeedRecipeProvider unmocked), only DB-touching functions mocked.
 */
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useFocusEffect: (effect: () => void) => require('react').useEffect(effect, [effect]),
}));
jest.mock('../../../../data', () => ({ database: {} }));
jest.mock('../../../../data/plannedMeals', () => ({
  ...jest.requireActual('../../../../data/plannedMeals'),
  getPlannedMealsForDates: jest.fn(),
}));
jest.mock('../../../../data/shoppingListChecks');

import { getPlannedMealsForDates, getPlannerWeekDates } from '../../../../data/plannedMeals';
import { clearAllChecks, getCheckedItemKeys, setItemChecked } from '../../../../data/shoppingListChecks';

const mockedGetPlannedMealsForDates = getPlannedMealsForDates as jest.Mock;
const mockedGetCheckedItemKeys = getCheckedItemKeys as jest.Mock;
const mockedSetItemChecked = setItemChecked as jest.Mock;
const mockedClearAllChecks = clearAllChecks as jest.Mock;

function renderScreen() {
  return render(<ShoppingListScreen />);
}

describe('ShoppingListScreen', () => {
  const today = getPlannerWeekDates()[0];

  beforeEach(() => {
    mockedGetPlannedMealsForDates.mockReset();
    mockedGetCheckedItemKeys.mockReset();
    mockedSetItemChecked.mockReset();
    mockedClearAllChecks.mockReset();

    mockedGetPlannedMealsForDates.mockResolvedValue([]);
    mockedGetCheckedItemKeys.mockResolvedValue(new Set());
    mockedSetItemChecked.mockResolvedValue(undefined);
    mockedClearAllChecks.mockResolvedValue(undefined);
  });

  it('shows the empty state when nothing is planned for the week', async () => {
    await renderScreen();

    expect(await screen.findByText(/Nothing planned yet/)).toBeOnTheScreen();
  });

  it('renders grouped, summed items for a filled slot', async () => {
    mockedGetPlannedMealsForDates.mockResolvedValue([
      { id: 'p1', plannedDate: today, mealSlot: 'dinner', recipeId: 'grilled-salmon-quinoa-bowl' },
    ]);

    await renderScreen();

    expect(await screen.findByText('Produce')).toBeOnTheScreen();
    expect(screen.getByText('1 whole lemon')).toBeOnTheScreen();
    expect(screen.getByText('Protein')).toBeOnTheScreen();
    expect(screen.getByText('2 whole salmon fillet')).toBeOnTheScreen();
  });

  it('sums quantities across two slots sharing an ingredient name+unit', async () => {
    // roasted-vegetable-buddha-bowl and baked-sweet-potato-chickpeas both
    // include "1 can chickpeas" — should sum to 2 cans, not two line items.
    mockedGetPlannedMealsForDates.mockResolvedValue([
      { id: 'p1', plannedDate: today, mealSlot: 'lunch', recipeId: 'roasted-vegetable-buddha-bowl' },
      { id: 'p2', plannedDate: today, mealSlot: 'dinner', recipeId: 'baked-sweet-potato-chickpeas' },
    ]);

    await renderScreen();

    expect(await screen.findByText('2 can chickpeas')).toBeOnTheScreen();
    expect(screen.queryByText('1 can chickpeas')).toBeNull();
  });

  it('rounds a repeating-decimal ingredient quantity for display (regression, 2026-07-29 — owner caught "0.3333333333333333 Cup Raisins")', async () => {
    // The "ambrosia" seed recipe's own "flaked coconut" ingredient is
    // stored as 0.3333333333333333 cup (an ingested "1/3 cup") — real
    // data, not a synthetic fixture.
    mockedGetPlannedMealsForDates.mockResolvedValue([
      { id: 'p1', plannedDate: today, mealSlot: 'snack', recipeId: 'ambrosia' },
    ]);

    await renderScreen();

    expect(await screen.findByText('0.3 cup flaked coconut')).toBeOnTheScreen();
    expect(screen.queryByText(/0\.3333/)).toBeNull();
  });

  it('toggles a checkbox and calls setItemChecked in both directions', async () => {
    mockedGetPlannedMealsForDates.mockResolvedValue([
      { id: 'p1', plannedDate: today, mealSlot: 'dinner', recipeId: 'grilled-salmon-quinoa-bowl' },
    ]);

    await renderScreen();
    await screen.findByText('1 whole lemon');

    await fireEvent.press(screen.getByLabelText('Check lemon'));
    expect(mockedSetItemChecked).toHaveBeenCalledWith({}, 'lemon|whole', true);

    await fireEvent.press(screen.getByLabelText('Uncheck lemon'));
    expect(mockedSetItemChecked).toHaveBeenCalledWith({}, 'lemon|whole', false);
  });

  it('renders previously-checked items as already checked on load', async () => {
    mockedGetPlannedMealsForDates.mockResolvedValue([
      { id: 'p1', plannedDate: today, mealSlot: 'dinner', recipeId: 'grilled-salmon-quinoa-bowl' },
    ]);
    mockedGetCheckedItemKeys.mockResolvedValue(new Set(['lemon|whole']));

    await renderScreen();

    expect(await screen.findByLabelText('Uncheck lemon')).toBeOnTheScreen();
  });

  it('shows "Clear checked items" only when something is checked, and calls clearAllChecks', async () => {
    mockedGetPlannedMealsForDates.mockResolvedValue([
      { id: 'p1', plannedDate: today, mealSlot: 'dinner', recipeId: 'grilled-salmon-quinoa-bowl' },
    ]);
    mockedGetCheckedItemKeys.mockResolvedValue(new Set(['lemon|whole']));

    await renderScreen();
    await screen.findByLabelText('Uncheck lemon');

    expect(screen.getByText('Clear checked items')).toBeOnTheScreen();
    await fireEvent.press(screen.getByText('Clear checked items'));

    expect(mockedClearAllChecks).toHaveBeenCalledWith({});
    expect(await screen.findByLabelText('Check lemon')).toBeOnTheScreen();
  });

  it('hides "Clear checked items" when nothing is checked', async () => {
    mockedGetPlannedMealsForDates.mockResolvedValue([
      { id: 'p1', plannedDate: today, mealSlot: 'dinner', recipeId: 'grilled-salmon-quinoa-bowl' },
    ]);

    await renderScreen();
    await screen.findByText('1 whole lemon');

    expect(screen.queryByText('Clear checked items')).toBeNull();
  });
});
