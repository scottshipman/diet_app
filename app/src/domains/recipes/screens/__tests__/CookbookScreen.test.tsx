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
});
