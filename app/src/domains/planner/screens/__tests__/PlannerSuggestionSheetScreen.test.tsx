import { render, screen, fireEvent, waitFor } from '@testing-library/react-native';
import PlannerSuggestionSheetScreen from '../PlannerSuggestionSheetScreen';

/**
 * Same jest-expo WatermelonDB-mocking need as MealSuggestionChatScreen.test.tsx.
 *
 * `allRecipes` (the screen's real corpus, hand-authored + ~1,072 ingested
 * MyPlate recipes) is pinned back down to just the 15 hand-authored ones
 * for this file, same as MealSuggestionChatScreen.test.tsx — several tests
 * below depend on a specific recipe (`overnight-oats-berries-walnuts`)
 * surviving `shortlistCandidatesByQuery`'s cap (Phase 8 follow-up,
 * 2026-07-22), which the much larger real corpus no longer guarantees.
 */
jest.mock('../../../../providers/mock/allRecipes', () => ({
  ALL_RECIPES: jest.requireActual('../../../../providers/mock/recipes').SEED_RECIPES,
}));
jest.mock('../../../../data', () => ({ database: {} }));
jest.mock('../../../../data/activeConditions');
jest.mock('../../../../data/foodPreferences');
jest.mock('../../../../data/favoriteRecipes');
jest.mock('../../../../data/plannedMeals');

const mockSuggest = jest.fn();
jest.mock('../../../../providers/real/RealMealSuggestionProvider', () => ({
  RealMealSuggestionProvider: class {
    suggest(...args: unknown[]) {
      return mockSuggest(...args);
    }
  },
}));

import { getActiveConditionIds } from '../../../../data/activeConditions';
import { getFoodPreferences } from '../../../../data/foodPreferences';
import { getFavoriteRecipeIds, setRecipeFavorited } from '../../../../data/favoriteRecipes';
import { setPlannedMeal } from '../../../../data/plannedMeals';

const mockedGetActiveConditionIds = getActiveConditionIds as jest.Mock;
const mockedGetFoodPreferences = getFoodPreferences as jest.Mock;
const mockedGetFavoriteRecipeIds = getFavoriteRecipeIds as jest.Mock;
const mockedSetRecipeFavorited = setRecipeFavorited as jest.Mock;
const mockedSetPlannedMeal = setPlannedMeal as jest.Mock;

const mockGoBack = jest.fn();
const mockNavigate = jest.fn();

function renderScreen() {
  const route = { params: { plannedDate: '2026-07-21', mealSlot: 'breakfast' } };
  return render(
    <PlannerSuggestionSheetScreen
      route={route as never}
      navigation={{ goBack: mockGoBack, navigate: mockNavigate } as never}
    />,
  );
}

describe('PlannerSuggestionSheetScreen', () => {
  beforeEach(() => {
    mockedGetActiveConditionIds.mockReset();
    mockedGetFoodPreferences.mockReset();
    mockedGetFavoriteRecipeIds.mockReset();
    mockedSetRecipeFavorited.mockReset();
    mockedSetPlannedMeal.mockReset();
    mockSuggest.mockReset();
    mockGoBack.mockClear();
    mockNavigate.mockClear();

    mockedGetActiveConditionIds.mockResolvedValue([]);
    mockedGetFoodPreferences.mockResolvedValue(null);
    mockedGetFavoriteRecipeIds.mockResolvedValue(new Set());
    mockedSetRecipeFavorited.mockResolvedValue(undefined);
    mockedSetPlannedMeal.mockResolvedValue(undefined);
  });

  it('auto-runs a suggestion request hard-filtered to the slot meal type, with no query typing needed', async () => {
    mockSuggest.mockResolvedValue([{ recipeId: 'overnight-oats-berries-walnuts', reason: 'Quick and easy.' }]);

    await render(
      <PlannerSuggestionSheetScreen
        route={{ params: { plannedDate: '2026-07-21', mealSlot: 'breakfast' } } as never}
        navigation={{ goBack: mockGoBack, navigate: mockNavigate } as never}
      />,
    );

    expect(await screen.findByText('Overnight Oats with Berries & Walnuts')).toBeOnTheScreen();
    const sentCandidates = mockSuggest.mock.calls[0][0].candidates;
    expect(sentCandidates.every((c: { mealType: string }) => c.mealType === 'breakfast')).toBe(true);
  });

  it('falls back to the plain candidate list when the provider throws', async () => {
    mockSuggest.mockRejectedValue(new Error('boom'));

    await renderScreen();

    expect(await screen.findByText(/Personalized suggestions aren.t available right now/)).toBeOnTheScreen();
  });

  it('fills the slot and dismisses the modal when a suggestion is accepted', async () => {
    mockSuggest.mockResolvedValue([{ recipeId: 'overnight-oats-berries-walnuts', reason: 'Quick and easy.' }]);
    await renderScreen();

    await fireEvent.press(await screen.findByText('Overnight Oats with Berries & Walnuts'));

    expect(mockedSetPlannedMeal).toHaveBeenCalledWith({}, '2026-07-21', 'breakfast', 'overnight-oats-berries-walnuts');
    await waitFor(() => expect(mockGoBack).toHaveBeenCalled());
  });

  it('lists favorited recipes under the Cookbook tab and fills the slot on tap', async () => {
    mockSuggest.mockResolvedValue([]);
    mockedGetFavoriteRecipeIds.mockResolvedValue(new Set(['turkey-chili']));

    await renderScreen();
    await screen.findByText(/Personalized suggestions aren.t available right now|No recipes match/);

    await fireEvent.press(screen.getByText('Cookbook'));
    await fireEvent.press(await screen.findByText('Turkey Chili'));

    expect(mockedSetPlannedMeal).toHaveBeenCalledWith({}, '2026-07-21', 'breakfast', 'turkey-chili');
    await waitFor(() => expect(mockGoBack).toHaveBeenCalled());
  });

  it('shows an empty state under Cookbook when nothing is favorited', async () => {
    mockSuggest.mockResolvedValue([]);
    mockedGetFavoriteRecipeIds.mockResolvedValue(new Set());

    await renderScreen();
    await fireEvent.press(screen.getByText('Cookbook'));

    expect(await screen.findByText(/No favorites yet/)).toBeOnTheScreen();
  });

  it('navigates to full recipe search in pick mode from the Search tab', async () => {
    mockSuggest.mockResolvedValue([]);
    await renderScreen();

    await fireEvent.press(screen.getByText('Search'));
    await fireEvent.press(screen.getByText('Search full recipe corpus'));

    expect(mockNavigate).toHaveBeenCalledWith('Main', {
      screen: 'Cookbook',
      params: { screen: 'RecipeList', params: { pickMode: { plannedDate: '2026-07-21', mealSlot: 'breakfast' } } },
    });
  });
});
