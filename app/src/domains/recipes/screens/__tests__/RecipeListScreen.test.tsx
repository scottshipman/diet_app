import { render, screen, fireEvent, waitFor } from '@testing-library/react-native';
import RecipeListScreen from '../RecipeListScreen';

/**
 * Same pattern as TrackerScreen.test.tsx — `useFocusEffect` mocked down to
 * a plain `useEffect` for this standalone single-screen test, and the real
 * WatermelonDB singleton (touched via data/favoriteRecipes, Phase 11) is
 * mocked to avoid the native SQLiteAdapter under jest-expo.
 */
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useFocusEffect: (effect: () => void) => require('react').useEffect(effect, [effect]),
}));
jest.mock('../../../../data', () => ({ database: {} }));
jest.mock('../../../../data/favoriteRecipes');
jest.mock('../../../../data/plannedMeals');

import { getFavoriteRecipeIds, setRecipeFavorited } from '../../../../data/favoriteRecipes';
import { setPlannedMeal } from '../../../../data/plannedMeals';

const mockedGetFavoriteRecipeIds = getFavoriteRecipeIds as jest.Mock;
const mockedSetRecipeFavorited = setRecipeFavorited as jest.Mock;
const mockedSetPlannedMeal = setPlannedMeal as jest.Mock;

function makeNavigation() {
  return { navigate: jest.fn() } as unknown as { navigate: jest.Mock };
}

describe('RecipeListScreen', () => {
  beforeEach(() => {
    mockedGetFavoriteRecipeIds.mockReset();
    mockedGetFavoriteRecipeIds.mockResolvedValue(new Set());
    mockedSetRecipeFavorited.mockReset();
    mockedSetRecipeFavorited.mockResolvedValue(undefined);
    mockedSetPlannedMeal.mockReset();
    mockedSetPlannedMeal.mockResolvedValue(undefined);
  });

  it('lists seed recipes by default (no search query)', async () => {
    const navigation = makeNavigation();
    await render(<RecipeListScreen navigation={navigation as never} route={{} as never} />);

    expect(await screen.findByText('Turkey Chili')).toBeOnTheScreen();
  });

  it('filters recipes as the user types a search query', async () => {
    const navigation = makeNavigation();
    await render(<RecipeListScreen navigation={navigation as never} route={{} as never} />);
    await screen.findByText('Turkey Chili');

    await fireEvent.changeText(screen.getByLabelText('Search recipes'), 'salmon');

    expect(await screen.findByText('Grilled Salmon & Quinoa Bowl')).toBeOnTheScreen();
    // VirtualizedList recycles off-screen cells on its own timer, so give
    // the stale "Turkey Chili" cell a beat to actually unmount rather than
    // asserting synchronously right after the new item appears.
    await waitFor(() => expect(screen.queryByText('Turkey Chili')).toBeNull());
  });

  it('shows an empty state when no recipe matches the search', async () => {
    const navigation = makeNavigation();
    await render(<RecipeListScreen navigation={navigation as never} route={{} as never} />);
    await screen.findByText('Turkey Chili');

    await fireEvent.changeText(screen.getByLabelText('Search recipes'), 'not a real recipe at all');

    expect(await screen.findByText('No recipes match your search.')).toBeOnTheScreen();
  });

  it('navigates to RecipeDetail with the selected recipe id when not in pick mode', async () => {
    const navigation = makeNavigation();
    await render(<RecipeListScreen navigation={navigation as never} route={{} as never} />);

    await fireEvent.changeText(screen.getByLabelText('Search recipes'), 'Turkey Chili');
    await fireEvent.press(await screen.findByText('Turkey Chili'));

    expect(navigation.navigate).toHaveBeenCalledWith('RecipeDetail', { recipeId: 'turkey-chili' });
  });

  it('fills the planner slot and returns to Planner instead of opening RecipeDetail, when in pick mode (Phase 11)', async () => {
    const navigation = makeNavigation();
    const route = { params: { pickMode: { plannedDate: '2026-07-21', mealSlot: 'dinner' } } };
    await render(<RecipeListScreen navigation={navigation as never} route={route as never} />);

    await fireEvent.changeText(screen.getByLabelText('Search recipes'), 'Turkey Chili');
    await fireEvent.press(await screen.findByText('Turkey Chili'));

    expect(mockedSetPlannedMeal).toHaveBeenCalledWith({}, '2026-07-21', 'dinner', 'turkey-chili');
    expect(navigation.navigate).toHaveBeenCalledWith('Main', { screen: 'Planner' });
    expect(navigation.navigate).not.toHaveBeenCalledWith('RecipeDetail', expect.anything());
  });

  it('toggles a recipe as favorited', async () => {
    const navigation = makeNavigation();
    await render(<RecipeListScreen navigation={navigation as never} route={{} as never} />);
    await screen.findByText('Turkey Chili');

    const toggles = await screen.findAllByLabelText('Add to favorites');
    await fireEvent.press(toggles[0]);

    expect(mockedSetRecipeFavorited).toHaveBeenCalled();
  });

  it('navigates to AddToPlan when "+ Add to plan" is pressed, when not in pick mode', async () => {
    const navigation = makeNavigation();
    await render(<RecipeListScreen navigation={navigation as never} route={{} as never} />);
    await screen.findByText('Turkey Chili');

    await fireEvent.press((await screen.findAllByText('+ Add to plan'))[0]);

    expect(navigation.navigate).toHaveBeenCalledWith('AddToPlan', expect.objectContaining({ recipeId: expect.any(String) }));
  });

  it('hides "+ Add to plan" in pick mode, since the row itself already assigns the slot', async () => {
    const navigation = makeNavigation();
    const route = { params: { pickMode: { plannedDate: '2026-07-21', mealSlot: 'dinner' } } };
    await render(<RecipeListScreen navigation={navigation as never} route={route as never} />);
    await screen.findByText('Turkey Chili');

    expect(screen.queryByText('+ Add to plan')).toBeNull();
  });

  it('filters the recipe list by meal-type tab', async () => {
    const navigation = makeNavigation();
    await render(<RecipeListScreen navigation={navigation as never} route={{} as never} />);
    await screen.findByText('Turkey Chili');
    expect(screen.getByText('Overnight Oats with Berries & Walnuts')).toBeOnTheScreen();

    await fireEvent.press(screen.getByText('Breakfast'));

    expect(screen.getByText('Overnight Oats with Berries & Walnuts')).toBeOnTheScreen();
    expect(screen.queryByText('Turkey Chili')).toBeNull();

    await fireEvent.press(screen.getByText('All'));
    expect(screen.getByText('Turkey Chili')).toBeOnTheScreen();
  });

  it('combines the meal-type tab with the search query', async () => {
    const navigation = makeNavigation();
    await render(<RecipeListScreen navigation={navigation as never} route={{} as never} />);
    await screen.findByText('Turkey Chili');

    await fireEvent.changeText(screen.getByLabelText('Search recipes'), 'Turkey Chili');
    await fireEvent.press(screen.getByText('Breakfast'));

    expect(await screen.findByText('No recipes match your search.')).toBeOnTheScreen();
  });
});
