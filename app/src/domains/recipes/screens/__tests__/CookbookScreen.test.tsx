import { render, screen, fireEvent } from '@testing-library/react-native';
import CookbookScreen from '../CookbookScreen';

/**
 * Same pattern as TrackerScreen.test.tsx — `useFocusEffect` mocked down to
 * a plain `useEffect`, and the real WatermelonDB singleton (touched via
 * data/favoriteRecipes, Phase 11) mocked to avoid the native SQLiteAdapter
 * under jest-expo.
 */
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useFocusEffect: (effect: () => void) => require('react').useEffect(effect, [effect]),
}));
jest.mock('../../../../data', () => ({ database: {} }));
jest.mock('../../../../data/favoriteRecipes');

import { getFavoriteRecipeIds, setRecipeFavorited } from '../../../../data/favoriteRecipes';

const mockedGetFavoriteRecipeIds = getFavoriteRecipeIds as jest.Mock;
const mockedSetRecipeFavorited = setRecipeFavorited as jest.Mock;

const mockNavigate = jest.fn();

function renderScreen() {
  return render(<CookbookScreen navigation={{ navigate: mockNavigate } as never} route={{} as never} />);
}

describe('CookbookScreen', () => {
  beforeEach(() => {
    mockedGetFavoriteRecipeIds.mockReset();
    mockedSetRecipeFavorited.mockReset();
    mockedSetRecipeFavorited.mockResolvedValue(undefined);
    mockNavigate.mockClear();
  });

  it('shows an empty state when nothing is favorited', async () => {
    mockedGetFavoriteRecipeIds.mockResolvedValue(new Set());
    await renderScreen();

    expect(await screen.findByText(/No favorites yet/)).toBeOnTheScreen();
  });

  it('lists favorited recipes', async () => {
    mockedGetFavoriteRecipeIds.mockResolvedValue(new Set(['turkey-chili', 'grilled-salmon-quinoa-bowl']));
    await renderScreen();

    expect(await screen.findByText('Turkey Chili')).toBeOnTheScreen();
    expect(screen.getByText('Grilled Salmon & Quinoa Bowl')).toBeOnTheScreen();
    expect(screen.queryByText(/No favorites yet/)).toBeNull();
  });

  it('navigates to RecipeDetail when a favorited recipe is tapped', async () => {
    mockedGetFavoriteRecipeIds.mockResolvedValue(new Set(['turkey-chili']));
    await renderScreen();

    await fireEvent.press(await screen.findByText('Turkey Chili'));

    expect(mockNavigate).toHaveBeenCalledWith('RecipeDetail', { recipeId: 'turkey-chili' });
  });

  it('unfavorites a recipe from the list', async () => {
    mockedGetFavoriteRecipeIds.mockResolvedValue(new Set(['turkey-chili']));
    await renderScreen();
    await screen.findByText('Turkey Chili');

    await fireEvent.press(screen.getByLabelText('Remove from favorites'));

    expect(mockedSetRecipeFavorited).toHaveBeenCalledWith({}, 'turkey-chili', false);
  });

  it('still links to Browse recipes and Ask for a suggestion', async () => {
    mockedGetFavoriteRecipeIds.mockResolvedValue(new Set());
    await renderScreen();
    await screen.findByText(/No favorites yet/);

    await fireEvent.press(screen.getByText('Browse recipes'));
    expect(mockNavigate).toHaveBeenCalledWith('RecipeList');

    await fireEvent.press(screen.getByText('Ask for a suggestion'));
    expect(mockNavigate).toHaveBeenCalledWith('MealSuggestionChat');
  });

  it('does not show meal-type tabs when there are no favorites', async () => {
    mockedGetFavoriteRecipeIds.mockResolvedValue(new Set());
    await renderScreen();
    await screen.findByText(/No favorites yet/);

    expect(screen.queryByText('Breakfast')).toBeNull();
  });

  it('filters the favorites list by meal-type tab', async () => {
    mockedGetFavoriteRecipeIds.mockResolvedValue(new Set(['turkey-chili', 'overnight-oats-berries-walnuts']));
    await renderScreen();
    await screen.findByText('Turkey Chili');
    expect(screen.getByText('Overnight Oats with Berries & Walnuts')).toBeOnTheScreen();

    await fireEvent.press(screen.getByText('Breakfast'));

    expect(screen.getByText('Overnight Oats with Berries & Walnuts')).toBeOnTheScreen();
    expect(screen.queryByText('Turkey Chili')).toBeNull();

    await fireEvent.press(screen.getByText('All'));
    expect(screen.getByText('Turkey Chili')).toBeOnTheScreen();
  });

  it('shows a meal-type-specific empty state when the tab has no favorites', async () => {
    mockedGetFavoriteRecipeIds.mockResolvedValue(new Set(['turkey-chili']));
    await renderScreen();
    await screen.findByText('Turkey Chili');

    await fireEvent.press(screen.getByText('Breakfast'));

    expect(await screen.findByText('No favorited breakfast recipes yet.')).toBeOnTheScreen();
  });

  it('navigates to AddToPlan when "+ Add to plan" is pressed on a favorited row', async () => {
    mockedGetFavoriteRecipeIds.mockResolvedValue(new Set(['turkey-chili']));
    await renderScreen();
    await screen.findByText('Turkey Chili');

    await fireEvent.press(screen.getByText('+ Add to plan'));

    expect(mockNavigate).toHaveBeenCalledWith('AddToPlan', { recipeId: 'turkey-chili' });
  });

  it('keeps Browse recipes/Ask for a suggestion reachable even with every seed recipe favorited (2026-07-22 fixed-footer layout)', async () => {
    // Regression test for the "buttons fall below the fold" bug: with a
    // long favorites list, Browse/Ask now live in a fixed footer outside
    // the scrolling favorites list, not appended after it — so they're
    // still in the tree (and pressable) regardless of list length.
    const allSeedRecipeIds = [
      'grilled-salmon-quinoa-bowl',
      'overnight-oats-berries-walnuts',
      'turkey-chili',
      'greek-yogurt-parfait',
      'vegetable-tofu-stir-fry',
      'whole-wheat-pasta-marinara',
      'black-bean-tacos',
      'roasted-vegetable-buddha-bowl',
      'egg-white-veggie-omelet',
      'baked-sweet-potato-chickpeas',
      'grilled-chicken-salad',
      'low-sodium-chicken-soup',
      'homestyle-miso-ramen-bowl',
      'cinnamon-roll-french-toast-bake',
      'berry-smoothie-bowl',
    ];
    mockedGetFavoriteRecipeIds.mockResolvedValue(new Set(allSeedRecipeIds));
    await renderScreen();
    await screen.findByText('Turkey Chili');

    await fireEvent.press(screen.getByText('Browse recipes'));
    expect(mockNavigate).toHaveBeenCalledWith('RecipeList');

    await fireEvent.press(screen.getByText('Ask for a suggestion'));
    expect(mockNavigate).toHaveBeenCalledWith('MealSuggestionChat');
  });
});
