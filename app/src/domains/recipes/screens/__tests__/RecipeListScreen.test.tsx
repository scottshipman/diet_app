import { render, screen, fireEvent, waitFor } from '@testing-library/react-native';
import RecipeListScreen from '../RecipeListScreen';

function makeNavigation() {
  return { navigate: jest.fn() } as unknown as { navigate: jest.Mock };
}

describe('RecipeListScreen', () => {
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

  it('navigates to RecipeDetail with the selected recipe id', async () => {
    const navigation = makeNavigation();
    await render(<RecipeListScreen navigation={navigation as never} route={{} as never} />);

    await fireEvent.changeText(screen.getByLabelText('Search recipes'), 'Turkey Chili');
    await fireEvent.press(await screen.findByText('Turkey Chili'));

    expect(navigation.navigate).toHaveBeenCalledWith('RecipeDetail', { recipeId: 'turkey-chili' });
  });
});
