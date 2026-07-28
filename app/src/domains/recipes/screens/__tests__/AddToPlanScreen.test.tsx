import { render, screen, fireEvent, waitFor } from '@testing-library/react-native';
import AddToPlanScreen from '../AddToPlanScreen';
import { getPlannerWeekDates } from '../../../../data/plannedMeals';

/**
 * Same mocking convention as PlannerSuggestionSheetScreen.test.tsx — real
 * seed data (SeedRecipeProvider unmocked), only the DB-touching data-layer
 * functions mocked; getPlannerWeekDates (pure date math) stays real.
 */
jest.mock('../../../../data', () => ({ database: {} }));
jest.mock('../../../../data/plannedMeals', () => ({
  ...jest.requireActual('../../../../data/plannedMeals'),
  getPlannedMealsForDates: jest.fn(),
  setPlannedMeal: jest.fn(),
}));

import { getPlannedMealsForDates, setPlannedMeal } from '../../../../data/plannedMeals';

const mockedGetPlannedMealsForDates = getPlannedMealsForDates as jest.Mock;
const mockedSetPlannedMeal = setPlannedMeal as jest.Mock;

const mockGoBack = jest.fn();
const mockDispatch = jest.fn();
const WEEKDAY_LABEL = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function labelFor(dateKey: string): string {
  const date = new Date(dateKey + 'T00:00:00');
  return `${WEEKDAY_LABEL[date.getDay()]} ${date.getDate()}`;
}

function renderScreen(recipeId = 'turkey-chili') {
  return render(
    <AddToPlanScreen
      route={{ key: 'AddToPlan', name: 'AddToPlan', params: { recipeId } } as never}
      navigation={{ goBack: mockGoBack, dispatch: mockDispatch } as never}
    />
  );
}

describe('AddToPlanScreen', () => {
  const weekDates = getPlannerWeekDates();

  beforeEach(() => {
    mockedGetPlannedMealsForDates.mockReset();
    mockedSetPlannedMeal.mockReset();
    mockGoBack.mockClear();
    mockDispatch.mockClear();
    mockedGetPlannedMealsForDates.mockResolvedValue([]);
    mockedSetPlannedMeal.mockResolvedValue(undefined);
  });

  it('shows the recipe name and one row per day in the visible week, all empty', async () => {
    await renderScreen('turkey-chili');

    expect(await screen.findByText('Turkey Chili')).toBeOnTheScreen();
    expect(screen.getByText('Pick a day for dinner')).toBeOnTheScreen();
    for (const date of weekDates) {
      expect(screen.getByText(labelFor(date))).toBeOnTheScreen();
    }
    expect(screen.getAllByText('Empty')).toHaveLength(7);
  });

  it('only offers slots matching the recipe\'s own meal type, showing what\'s currently planned on a filled day', async () => {
    // grilled-salmon-quinoa-bowl is a dinner recipe already planned on day 3 —
    // turkey-chili (also dinner) should list day 3 as "Currently: ...".
    mockedGetPlannedMealsForDates.mockResolvedValue([
      { id: 'p1', plannedDate: weekDates[2], mealSlot: 'dinner', recipeId: 'grilled-salmon-quinoa-bowl' },
    ]);

    await renderScreen('turkey-chili');
    await screen.findByText('Turkey Chili');

    expect(screen.getByText('Currently: Grilled Salmon & Quinoa Bowl')).toBeOnTheScreen();
    expect(screen.getAllByText('Empty')).toHaveLength(6);
    for (const date of weekDates) {
      expect(screen.getByText(labelFor(date))).toBeOnTheScreen();
    }
  });

  it('sorts empty slots ahead of the one filled slot', async () => {
    mockedGetPlannedMealsForDates.mockResolvedValue([
      { id: 'p1', plannedDate: weekDates[2], mealSlot: 'dinner', recipeId: 'grilled-salmon-quinoa-bowl' },
    ]);

    const result = await renderScreen('turkey-chili');
    await screen.findByText('Turkey Chili');

    // Flatten the rendered tree's text nodes in document order and check the
    // filled day's own status text ("Currently: ...") comes after every
    // "Empty" status text, rather than asserting on a tautological index.
    const texts: string[] = [];
    function walk(node: unknown) {
      if (typeof node === 'string') {
        texts.push(node);
        return;
      }
      if (Array.isArray(node)) {
        node.forEach(walk);
        return;
      }
      if (node && typeof node === 'object' && 'children' in (node as Record<string, unknown>)) {
        walk((node as { children: unknown }).children);
      }
    }
    walk(result.toJSON());

    const lastEmptyIndex = texts.lastIndexOf('Empty');
    const filledIndex = texts.findIndex((t) => t === 'Currently: Grilled Salmon & Quinoa Bowl');
    expect(lastEmptyIndex).toBeGreaterThan(-1);
    expect(filledIndex).toBeGreaterThan(lastEmptyIndex);
  });

  it('assigns the recipe to an empty day, shows a confirmation naming the slot, and does not auto-dismiss within 3s (owner-reported gap, fixed/lengthened 2026-07-28: "couldn\'t read it fast enough")', async () => {
    await renderScreen('turkey-chili');
    await screen.findByText('Turkey Chili');

    await fireEvent.press(screen.getByText(labelFor(weekDates[0])));

    expect(mockedSetPlannedMeal).toHaveBeenCalledWith({}, weekDates[0], 'dinner', 'turkey-chili');
    expect(await screen.findByText('Added to your plan')).toBeOnTheScreen();
    expect(screen.getByText(`Turkey Chili · ${labelFor(weekDates[0])} · Dinner`)).toBeOnTheScreen();
    expect(mockGoBack).not.toHaveBeenCalled();

    // Still up 3s later — well short of the 5s hold — to guard against a
    // regression back to a too-short auto-dismiss.
    await new Promise((resolve) => setTimeout(resolve, 3000));
    expect(mockGoBack).not.toHaveBeenCalled();

    await waitFor(() => expect(mockGoBack).toHaveBeenCalled(), { timeout: 3000 });
  }, 10000);

  it('assigns (overwrites) a filled day when tapped, and confirms it, eventually going back on its own', async () => {
    mockedGetPlannedMealsForDates.mockResolvedValue([
      { id: 'p1', plannedDate: weekDates[2], mealSlot: 'dinner', recipeId: 'grilled-salmon-quinoa-bowl' },
    ]);
    await renderScreen('turkey-chili');
    await screen.findByText('Currently: Grilled Salmon & Quinoa Bowl');

    await fireEvent.press(screen.getByText(labelFor(weekDates[2])));

    expect(mockedSetPlannedMeal).toHaveBeenCalledWith({}, weekDates[2], 'dinner', 'turkey-chili');
    expect(await screen.findByText('Added to your plan')).toBeOnTheScreen();

    await waitFor(() => expect(mockGoBack).toHaveBeenCalled(), { timeout: 6000 });
  }, 10000);

  it('dismisses the confirmation early via the "Done" button, without waiting for the hold', async () => {
    await renderScreen('turkey-chili');
    await screen.findByText('Turkey Chili');

    await fireEvent.press(screen.getByText(labelFor(weekDates[0])));
    await screen.findByText('Added to your plan');
    expect(mockGoBack).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByText('Done'));

    expect(mockGoBack).toHaveBeenCalled();
  });

  it('shows "Recipe not found." for an unknown recipeId', async () => {
    await renderScreen('does-not-exist');

    expect(await screen.findByText('Recipe not found.')).toBeOnTheScreen();
  });

  it('pops back to Main (preserving its tab state) via popToTop when Close is pressed', async () => {
    await renderScreen('turkey-chili');
    await screen.findByText('Turkey Chili');

    await fireEvent.press(screen.getByText('Close'));

    expect(mockDispatch).toHaveBeenCalledWith(expect.objectContaining({ type: 'POP_TO_TOP' }));
  });
});
