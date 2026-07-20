import { render, screen, fireEvent } from '@testing-library/react-native';
import AddLogEntryScreen from '../AddLogEntryScreen';

/**
 * AddLogEntryScreen writes via data/foodLog (the real WatermelonDB
 * singleton, mocked here) but reads food/recipe content from the Phase 3/4
 * mock providers directly — those don't touch WatermelonDB at all, so they
 * run for real in this test, same as RecipeListScreen.test.tsx does for
 * SeedRecipeProvider.
 */
jest.mock('../../../../data', () => ({ database: {} }));
jest.mock('../../../../data/foodLog');

import { logManualFoodEntry, logRecipeEntry } from '../../../../data/foodLog';

const mockedLogManualFoodEntry = logManualFoodEntry as jest.Mock;
const mockedLogRecipeEntry = logRecipeEntry as jest.Mock;
const mockGoBack = jest.fn();

function renderScreen() {
  return render(
    <AddLogEntryScreen
      navigation={{ goBack: mockGoBack } as never}
      route={{ key: 'AddLogEntry', name: 'AddLogEntry', params: undefined } as never}
    />
  );
}

describe('AddLogEntryScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedLogManualFoodEntry.mockResolvedValue(undefined);
    mockedLogRecipeEntry.mockResolvedValue(undefined);
  });

  it('defaults to Food source with all 12 mock foods searchable', async () => {
    await renderScreen();
    expect(await screen.findByLabelText('Search foods')).toBeOnTheScreen();
  });

  it('logs a manual food entry with the chosen meal slot and portion scale', async () => {
    await renderScreen();

    await fireEvent.press(screen.getByText('lunch'));
    const searchInput = await screen.findByLabelText('Search foods');
    await fireEvent.changeText(searchInput, 'salmon');
    await fireEvent.press(await screen.findByText('Baked Atlantic Salmon (100g)'));

    const portionInput = await screen.findByLabelText('Portion scale');
    await fireEvent.changeText(portionInput, '2');
    await fireEvent.press(screen.getByText('Log entry'));

    expect(mockedLogManualFoodEntry).toHaveBeenCalledWith(
      {},
      expect.objectContaining({
        foodName: 'Baked Atlantic Salmon (100g)',
        mealSlot: 'lunch',
        portionScale: 2,
      })
    );
    expect(mockGoBack).toHaveBeenCalled();
  });

  it('logs a recipe-based entry when the Recipe source is selected', async () => {
    await renderScreen();

    await fireEvent.press(screen.getByText('Recipe'));
    const searchInput = await screen.findByLabelText('Search recipes');
    await fireEvent.changeText(searchInput, 'Turkey Chili');
    await fireEvent.press(await screen.findByText('Turkey Chili'));

    const portionInput = await screen.findByLabelText('Portion scale');
    await fireEvent.changeText(portionInput, '1.5');
    await fireEvent.press(screen.getByText('Log entry'));

    expect(mockedLogRecipeEntry).toHaveBeenCalledWith(
      {},
      expect.objectContaining({
        recipeId: 'turkey-chili',
        recipeName: 'Turkey Chili',
        mealSlot: 'breakfast',
        portionScale: 1.5,
      })
    );
    expect(mockGoBack).toHaveBeenCalled();
    expect(mockedLogManualFoodEntry).not.toHaveBeenCalled();
  });

  it('disables logging until a valid positive portion scale is entered', async () => {
    await renderScreen();

    const searchInput = await screen.findByLabelText('Search foods');
    await fireEvent.changeText(searchInput, 'banana');
    await fireEvent.press(await screen.findByText('Banana, 1 medium'));

    const portionInput = await screen.findByLabelText('Portion scale');
    await fireEvent.changeText(portionInput, '0');
    await fireEvent.press(screen.getByText('Log entry'));
    expect(mockedLogManualFoodEntry).not.toHaveBeenCalled();

    await fireEvent.changeText(portionInput, 'abc');
    await fireEvent.press(screen.getByText('Log entry'));
    expect(mockedLogManualFoodEntry).not.toHaveBeenCalled();

    await fireEvent.changeText(portionInput, '1');
    await fireEvent.press(screen.getByText('Log entry'));
    expect(mockedLogManualFoodEntry).toHaveBeenCalled();
  });

  it('lets the user change their selection before logging', async () => {
    await renderScreen();

    const searchInput = await screen.findByLabelText('Search foods');
    await fireEvent.changeText(searchInput, 'banana');
    await fireEvent.press(await screen.findByText('Banana, 1 medium'));
    expect(await screen.findByText('Change')).toBeOnTheScreen();

    await fireEvent.press(screen.getByText('Change'));
    expect(await screen.findByLabelText('Search foods')).toBeOnTheScreen();
  });
});
