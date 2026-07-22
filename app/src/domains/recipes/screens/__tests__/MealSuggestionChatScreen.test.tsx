import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import MealSuggestionChatScreen from '../MealSuggestionChatScreen';

/**
 * Same jest-expo WatermelonDB-mocking need as RecipeDetailScreen.test.tsx
 * — see app/README.md "Testing".
 *
 * `allRecipes` (the screen's real corpus, hand-authored + ~1,072 ingested
 * MyPlate recipes) is pinned back down to just the 15 hand-authored ones
 * for this file — the "no candidates" test below depends on that corpus's
 * exact, well-known composition, which the much larger real corpus no
 * longer satisfies.
 */
jest.mock('../../../../providers/mock/allRecipes', () => ({
  ALL_RECIPES: jest.requireActual('../../../../providers/mock/recipes').SEED_RECIPES,
}));
jest.mock('../../../../data', () => ({ database: {} }));
jest.mock('../../../../data/activeConditions');
jest.mock('../../../../data/foodPreferences');
jest.mock('../../../../data/favoriteRecipes');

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

const mockedGetActiveConditionIds = getActiveConditionIds as jest.Mock;
const mockedGetFoodPreferences = getFoodPreferences as jest.Mock;
const mockedGetFavoriteRecipeIds = getFavoriteRecipeIds as jest.Mock;
const mockedSetRecipeFavorited = setRecipeFavorited as jest.Mock;

const mockNavigate = jest.fn();
const mockPush = jest.fn();
const mockDispatch = jest.fn();

async function renderScreen(initialQuery?: string) {
  return render(
    <MealSuggestionChatScreen
      route={{ key: 'MealSuggestionChat', name: 'MealSuggestionChat', params: initialQuery ? { initialQuery } : undefined } as never}
      navigation={{ navigate: mockNavigate, push: mockPush, dispatch: mockDispatch } as never}
    />,
  );
}

async function ask(text: string) {
  await fireEvent.changeText(screen.getByPlaceholderText('What are you in the mood for?'), text);
  await fireEvent.press(screen.getByText('Ask'));
}

describe('MealSuggestionChatScreen', () => {
  beforeEach(() => {
    mockedGetActiveConditionIds.mockReset();
    mockedGetFoodPreferences.mockReset();
    mockedGetFavoriteRecipeIds.mockReset();
    mockedSetRecipeFavorited.mockReset();
    mockSuggest.mockReset();
    mockNavigate.mockClear();
    mockPush.mockClear();
    mockDispatch.mockClear();
    mockedGetActiveConditionIds.mockResolvedValue([]);
    mockedGetFoodPreferences.mockResolvedValue(null);
    mockedGetFavoriteRecipeIds.mockResolvedValue(new Set());
    mockedSetRecipeFavorited.mockResolvedValue(undefined);
  });

  it('shows the LLM-picked suggestions with their narration when the request succeeds', async () => {
    mockSuggest.mockResolvedValue([{ recipeId: 'turkey-chili', reason: 'Hearty and filling for dinner.' }]);

    await renderScreen();
    await ask('something hearty for dinner');

    expect(await screen.findByText('Turkey Chili')).toBeOnTheScreen();
    expect(screen.getByText('Hearty and filling for dinner.')).toBeOnTheScreen();
  });

  it('falls back to the plain pre-filtered candidate list, unranked, when the provider throws', async () => {
    mockSuggest.mockRejectedValue(new Error('boom'));

    await renderScreen();
    await ask('anything');

    expect(await screen.findByText(/Personalized suggestions aren.t available right now/)).toBeOnTheScreen();
    // Falls back to the deterministic candidate list rather than a blank screen.
    expect(screen.getByText('Turkey Chili')).toBeOnTheScreen();
  });

  it('falls back when the provider returns a pick outside the candidate list (already thrown by the provider, but double-checked at the UI layer too)', async () => {
    mockSuggest.mockResolvedValue([]);

    await renderScreen();
    await ask('anything');

    expect(await screen.findByText(/Personalized suggestions aren.t available right now/)).toBeOnTheScreen();
  });

  it('excludes a recipe that conflicts with an active condition from every candidate list, success or fallback', async () => {
    mockedGetActiveConditionIds.mockResolvedValue(['hypertension']);
    mockSuggest.mockRejectedValue(new Error('boom'));

    await renderScreen();
    await ask('anything');

    await screen.findByText(/Personalized suggestions aren.t available right now/);
    // homestyle-miso-ramen-bowl conflicts hypertension's sodium ceiling — must never appear.
    expect(screen.queryByText('Homestyle Miso Ramen Bowl')).not.toBeOnTheScreen();
  });

  it('shows a "no candidates" empty state when preferences filter out every recipe', async () => {
    // Every vegan-tagged seed recipe is excluded one way or another: the
    // allergens rule out vegetable-tofu-stir-fry and
    // roasted-vegetable-buddha-bowl, the disliked ingredient rules out
    // black-bean-tacos, and the dietary pattern itself rules out every
    // other (non-vegan) recipe.
    mockedGetFoodPreferences.mockResolvedValue({
      dietaryPattern: 'vegan',
      allergies: ['soybeans', 'sesame'],
      dislikedIngredients: ['black beans'],
      cookingTimePreference: null,
      equipment: [],
    });

    await renderScreen();
    await ask('anything');

    expect(await screen.findByText(/No recipes match your active conditions and preferences/)).toBeOnTheScreen();
    expect(mockSuggest).not.toHaveBeenCalled();
  });

  it('navigates to RecipeDetail when a suggestion card is tapped', async () => {
    mockSuggest.mockResolvedValue([{ recipeId: 'turkey-chili', reason: 'Good fit.' }]);

    await renderScreen();
    await ask('something for dinner');
    await fireEvent.press(await screen.findByText('Turkey Chili'));

    expect(mockNavigate).toHaveBeenCalledWith('RecipeDetail', { recipeId: 'turkey-chili' });
  });

  it('does nothing when Ask is pressed with an empty query', async () => {
    await renderScreen();
    await fireEvent.press(screen.getByText('Ask'));

    await waitFor(() => expect(mockSuggest).not.toHaveBeenCalled());
  });

  it('sends favorited candidates ahead of non-favorited ones to the suggestion provider (Phase 11)', async () => {
    mockedGetFavoriteRecipeIds.mockResolvedValue(new Set(['homestyle-miso-ramen-bowl']));
    mockSuggest.mockResolvedValue([]);

    await renderScreen();
    await ask('anything');

    await screen.findByText(/Personalized suggestions aren.t available right now/);
    const sentCandidates = mockSuggest.mock.calls[0][0].candidates;
    expect(sentCandidates[0].id).toBe('homestyle-miso-ramen-bowl');
  });

  it('toggles a suggested recipe as favorited without navigating away', async () => {
    mockSuggest.mockResolvedValue([{ recipeId: 'turkey-chili', reason: 'Good fit.' }]);

    await renderScreen();
    await ask('something for dinner');
    await screen.findByText('Turkey Chili');

    await fireEvent.press(screen.getByLabelText('Add to favorites'));

    expect(mockedSetRecipeFavorited).toHaveBeenCalledWith({}, 'turkey-chili', true);
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it('pushes AddToPlan (not navigate) when "Add to plan" is pressed on a result card', async () => {
    mockSuggest.mockResolvedValue([{ recipeId: 'turkey-chili', reason: 'Good fit.' }]);

    await renderScreen();
    await ask('something for dinner');
    await screen.findByText('Turkey Chili');

    await fireEvent.press(screen.getByText('+ Add to plan'));

    expect(mockPush).toHaveBeenCalledWith('AddToPlan', { recipeId: 'turkey-chili' });
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it('pops back to Main (preserving its tab state) via popToTop when Close is pressed', async () => {
    await renderScreen();

    await fireEvent.press(screen.getByText('Close'));

    // Deliberately popToTop, not navigate('Main') — see the handler's own
    // doc comment: navigate('Main') resets MainTabs to its default tab.
    expect(mockDispatch).toHaveBeenCalledWith(expect.objectContaining({ type: 'POP_TO_TOP' }));
    expect(mockNavigate).not.toHaveBeenCalledWith('Main');
  });

  it('pre-fills and auto-asks when reached with an initialQuery param (Tracker\'s "Revise your plan" link)', async () => {
    mockSuggest.mockResolvedValue([{ recipeId: 'turkey-chili', reason: 'Good fit.' }]);

    await renderScreen('Sodium');

    expect(screen.getByDisplayValue('Sodium')).toBeOnTheScreen();
    expect(await screen.findByText('Turkey Chili')).toBeOnTheScreen();
    expect(mockSuggest.mock.calls[0][0].query).toBe('Sodium');
  });

  it('does not auto-ask when reached with no initialQuery param', async () => {
    await renderScreen();

    await waitFor(() => expect(mockSuggest).not.toHaveBeenCalled());
  });
});
