import { fireEvent, render, screen } from '@testing-library/react-native';
import RecipeDetailScreen from '../RecipeDetailScreen';

/**
 * See app/README.md "Testing" — RecipeDetailScreen reads the real
 * WatermelonDB singleton via data/activeConditions, which must be mocked
 * under jest-expo to avoid triggering the real native SQLiteAdapter setup.
 */
jest.mock('../../../../data', () => ({ database: {} }));
jest.mock('../../../../data/activeConditions');
jest.mock('../../../../data/favoriteRecipes');

import { getActiveConditionIds } from '../../../../data/activeConditions';
import { getFavoriteRecipeIds, setRecipeFavorited } from '../../../../data/favoriteRecipes';

const mockedGetActiveConditionIds = getActiveConditionIds as jest.Mock;
const mockedGetFavoriteRecipeIds = getFavoriteRecipeIds as jest.Mock;
const mockedSetRecipeFavorited = setRecipeFavorited as jest.Mock;

const mockPush = jest.fn();

function renderScreen(recipeId?: string) {
  const route = { key: 'RecipeDetail', name: 'RecipeDetail', params: recipeId ? { recipeId } : undefined };
  return render(<RecipeDetailScreen route={route as never} navigation={{ push: mockPush } as never} />);
}

describe('RecipeDetailScreen', () => {
  beforeEach(() => {
    mockedGetActiveConditionIds.mockReset();
    mockedGetFavoriteRecipeIds.mockReset();
    mockedGetFavoriteRecipeIds.mockResolvedValue(new Set());
    mockedSetRecipeFavorited.mockReset();
    mockedSetRecipeFavorited.mockResolvedValue(undefined);
    mockPush.mockClear();
  });

  it('shows a not-found state for an unknown recipe id', async () => {
    mockedGetActiveConditionIds.mockResolvedValue([]);
    await renderScreen('not-a-real-recipe');

    expect(await screen.findByText('Recipe not found')).toBeOnTheScreen();
  });

  it('renders full recipe content for a known id', async () => {
    mockedGetActiveConditionIds.mockResolvedValue([]);
    await renderScreen('turkey-chili');

    expect(await screen.findByText('Turkey Chili')).toBeOnTheScreen();
    expect(screen.getByText(/Ground turkey chili/)).toBeOnTheScreen();
    expect(screen.getByText('• 1 lb ground turkey')).toBeOnTheScreen();
    expect(screen.getByText(/1\. Brown turkey/)).toBeOnTheScreen();
  });

  it('rounds a repeating-decimal ingredient quantity for display (regression, 2026-07-29 — same bug the owner caught in the Shopping List: an unformatted raw float leaking into an ingredient line)', async () => {
    // The "ambrosia" seed recipe's own "flaked coconut" ingredient is
    // stored as 0.3333333333333333 cup (an ingested "1/3 cup") — real
    // data, not a synthetic fixture.
    mockedGetActiveConditionIds.mockResolvedValue([]);
    await renderScreen('ambrosia');

    expect(await screen.findByText('Ambrosia')).toBeOnTheScreen();
    expect(screen.getByText('• 0.3 cup flaked coconut')).toBeOnTheScreen();
    expect(screen.queryByText(/0\.3333/)).toBeNull();
  });

  it('shows an empty state instead of fit status when no conditions are active', async () => {
    mockedGetActiveConditionIds.mockResolvedValue([]);
    await renderScreen('turkey-chili');

    expect(await screen.findByText(/Add your conditions in Settings/)).toBeOnTheScreen();
  });

  it('surfaces a genuine cross-condition conflict at the UI layer, not collapsed to one answer', async () => {
    mockedGetActiveConditionIds.mockResolvedValue(['type2_diabetes', 'ckd']);
    await renderScreen('homestyle-miso-ramen-bowl');

    // Per PRD Story 2's own example: fits one active condition, conflicts
    // with another, both facts shown in the same screen at once.
    expect(await screen.findByText(/Type 2 Diabetes \/ Prediabetes: Fits/)).toBeOnTheScreen();
    expect(screen.getByText(/Chronic Kidney Disease \(CKD\): Conflict/)).toBeOnTheScreen();

    // The specific numeric fact behind the conflict is shown, not just the flag.
    expect(screen.getByText(/Sodium: 2600 exceeds the daily 2000 limit/)).toBeOnTheScreen();
  });

  it('shows a "fits" recipe cleanly against a single active condition', async () => {
    mockedGetActiveConditionIds.mockResolvedValue(['hypertension']);
    await renderScreen('grilled-salmon-quinoa-bowl');

    expect(await screen.findByText(/Hypertension \(High Blood Pressure\): Fits/)).toBeOnTheScreen();
  });

  it('shows the real cited source under each condition-fit fact, in place of the removed LLM narration (owner-reported gap, 2026-07-28: recipe-level facts don\'t need day-tracking narration, but do need their threshold sourced)', async () => {
    mockedGetActiveConditionIds.mockResolvedValue(['hypertension']);
    await renderScreen('grilled-salmon-quinoa-bowl');

    expect(await screen.findByText(/Hypertension \(High Blood Pressure\): Fits/)).toBeOnTheScreen();
    expect(screen.getByText(/Source: American Heart Association/)).toBeOnTheScreen();
  });

  it('shows a source line per fact for a multi-condition, multi-rule recipe', async () => {
    mockedGetActiveConditionIds.mockResolvedValue(['type2_diabetes', 'ckd']);
    await renderScreen('homestyle-miso-ramen-bowl');

    expect(await screen.findByText(/Sodium: 2600 exceeds the daily 2000 limit/)).toBeOnTheScreen();
    // National Kidney Foundation sources every evaluated CKD rule shown
    // here (sodium, potassium, phosphorus) — confirms a source is looked
    // up and rendered per rule, not just once for the condition.
    expect(screen.getAllByText(/Source: National Kidney Foundation/).length).toBeGreaterThan(1);
  });

  it('shows unfavorited by default and favorites the recipe on tap (Phase 11)', async () => {
    mockedGetActiveConditionIds.mockResolvedValue([]);
    mockedGetFavoriteRecipeIds.mockResolvedValue(new Set());
    await renderScreen('turkey-chili');
    await screen.findByText('Turkey Chili');

    const toggle = await screen.findByLabelText('Add to favorites');
    await fireEvent.press(toggle);

    expect(mockedSetRecipeFavorited).toHaveBeenCalledWith({}, 'turkey-chili', true);
    expect(await screen.findByLabelText('Remove from favorites')).toBeOnTheScreen();
  });

  it('shows already-favorited state and unfavorites on tap', async () => {
    mockedGetActiveConditionIds.mockResolvedValue([]);
    mockedGetFavoriteRecipeIds.mockResolvedValue(new Set(['turkey-chili']));
    await renderScreen('turkey-chili');

    const toggle = await screen.findByLabelText('Remove from favorites');
    await fireEvent.press(toggle);

    expect(mockedSetRecipeFavorited).toHaveBeenCalledWith({}, 'turkey-chili', false);
    expect(await screen.findByLabelText('Add to favorites')).toBeOnTheScreen();
  });

  it('pushes AddToPlan for this recipe when "+ Add to plan" is pressed', async () => {
    mockedGetActiveConditionIds.mockResolvedValue([]);
    await renderScreen('turkey-chili');
    await screen.findByText('Turkey Chili');

    await fireEvent.press(screen.getByText('+ Add to plan'));

    expect(mockPush).toHaveBeenCalledWith('AddToPlan', { recipeId: 'turkey-chili' });
  });
});
