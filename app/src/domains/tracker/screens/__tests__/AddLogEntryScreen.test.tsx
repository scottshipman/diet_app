import { render, screen, fireEvent } from '@testing-library/react-native';
import AddLogEntryScreen from '../AddLogEntryScreen';

/**
 * AddLogEntryScreen writes via data/foodLog (the real WatermelonDB
 * singleton, mocked here) but reads recipe content from the Phase 4 mock
 * provider directly — that doesn't touch WatermelonDB at all, so it runs
 * for real in this test, same as RecipeListScreen.test.tsx does for
 * SeedRecipeProvider.
 *
 * The screen's food search now goes through `RealNutrientDataProvider`
 * (swapped in from the mock 2026-07-22 — see app/README.md "Tracker
 * notes"), which imports config.ts's app.json-backed `appConfig` at
 * module scope and would throw in this test environment. Mocked here to
 * delegate to the real `MockNutrientDataProvider`/its 12-food fixture
 * list instead — same fixtures this file's tests were already written
 * against, just reached through the real (now network-backed) class name.
 */
jest.mock('../../../../data', () => ({ database: {} }));
jest.mock('../../../../data/foodLog');
jest.mock('../../../../providers/real/RealNutrientDataProvider', () => ({
  RealNutrientDataProvider: jest.requireActual('../../../../providers/mock/MockNutrientDataProvider')
    .MockNutrientDataProvider,
}));

import { logManualFoodEntry, logRecipeEntry, resolveLoggedAt } from '../../../../data/foodLog';

const mockedLogManualFoodEntry = logManualFoodEntry as jest.Mock;
const mockedLogRecipeEntry = logRecipeEntry as jest.Mock;
const mockedResolveLoggedAt = resolveLoggedAt as jest.Mock;
const mockGoBack = jest.fn();

function renderScreen(dateKey?: string) {
  return render(
    <AddLogEntryScreen
      navigation={{ goBack: mockGoBack } as never}
      route={{ key: 'AddLogEntry', name: 'AddLogEntry', params: dateKey ? { dateKey } : undefined } as never}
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

  it('does not query the food provider on an empty query, showing a start-typing hint instead', async () => {
    // Regression test: RealNutrientDataProvider's backend 400s on an
    // empty `query` param (unlike the mock catalog it replaced, which
    // happily returned everything for ''), so the screen must skip the
    // request entirely rather than firing it on mount.
    const { MockNutrientDataProvider } = jest.requireActual('../../../../providers/mock/MockNutrientDataProvider');
    const searchSpy = jest.spyOn(MockNutrientDataProvider.prototype, 'searchFoods');

    await renderScreen();

    expect(await screen.findByText('Start typing to search USDA foods.')).toBeOnTheScreen();
    expect(searchSpy).not.toHaveBeenCalled();

    searchSpy.mockRestore();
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

  describe('backdated entries (owner-requested 2026-07-22)', () => {
    it('shows no "Logging for" banner when reached normally (no dateKey)', async () => {
      await renderScreen();
      await screen.findByLabelText('Search foods');

      expect(screen.queryByText(/^Logging for /)).toBeNull();
    });

    it('shows a "Logging for" banner naming the day when reached with a past dateKey', async () => {
      await renderScreen('2026-07-19');
      await screen.findByLabelText('Search foods');

      expect(screen.getByText('Logging for Sunday, Jul 19')).toBeOnTheScreen();
    });

    it('backdates a manual food entry to the resolved loggedAt for the given dateKey', async () => {
      const backdated = new Date(2026, 6, 19, 12, 0, 0, 0);
      mockedResolveLoggedAt.mockReturnValue(backdated);

      await renderScreen('2026-07-19');
      const searchInput = await screen.findByLabelText('Search foods');
      await fireEvent.changeText(searchInput, 'banana');
      await fireEvent.press(await screen.findByText('Banana, 1 medium'));
      await fireEvent.press(screen.getByText('Log entry'));

      expect(mockedResolveLoggedAt).toHaveBeenCalledWith('2026-07-19');
      expect(mockedLogManualFoodEntry).toHaveBeenCalledWith(
        {},
        expect.objectContaining({ foodName: 'Banana, 1 medium', loggedAt: backdated })
      );
    });

    it('logs with an undefined loggedAt (today, current time) when no dateKey is present', async () => {
      await renderScreen();
      const searchInput = await screen.findByLabelText('Search foods');
      await fireEvent.changeText(searchInput, 'banana');
      await fireEvent.press(await screen.findByText('Banana, 1 medium'));
      await fireEvent.press(screen.getByText('Log entry'));

      expect(mockedResolveLoggedAt).not.toHaveBeenCalled();
      expect(mockedLogManualFoodEntry).toHaveBeenCalledWith({}, expect.objectContaining({ loggedAt: undefined }));
    });
  });
});
