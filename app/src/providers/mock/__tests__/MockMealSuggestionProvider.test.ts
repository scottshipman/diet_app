import { MockMealSuggestionProvider } from '../MockMealSuggestionProvider';
import type { SuggestionCandidate } from '../../MealSuggestionProvider';

function candidate(overrides: Partial<SuggestionCandidate> = {}): SuggestionCandidate {
  return {
    id: 'test-recipe',
    name: 'Test Recipe',
    mealType: 'dinner',
    description: 'A plain test recipe.',
    facts: [{ label: 'Hypertension', status: 'fits', detail: '10% of your sodium limit', evidenceStrength: 'strong' }],
    timeBand: '15_to_30',
    equipment: ['stovetop'],
    ...overrides,
  };
}

describe('MockMealSuggestionProvider', () => {
  it('returns an empty pick list when there are no candidates', async () => {
    const provider = new MockMealSuggestionProvider();
    const result = await provider.suggest({ query: 'something quick', candidates: [] });
    expect(result).toEqual([]);
  });

  it('prefers candidates whose name/description match the query', async () => {
    const salmon = candidate({ id: 'salmon-bowl', name: 'Grilled Salmon Bowl', description: 'Salmon and quinoa.' });
    const chili = candidate({ id: 'turkey-chili', name: 'Turkey Chili', description: 'Ground turkey chili.' });

    const provider = new MockMealSuggestionProvider();
    const result = await provider.suggest({ query: 'salmon dinner', candidates: [salmon, chili] });

    expect(result[0].recipeId).toBe('salmon-bowl');
  });

  it('every reason references the candidate by name, never generic boilerplate alone', async () => {
    const c = candidate({ name: 'Turkey Chili' });
    const provider = new MockMealSuggestionProvider();
    const result = await provider.suggest({ query: 'anything', candidates: [c] });

    expect(result[0].reason).toContain('Turkey Chili');
  });

  it('falls back to the first candidates when nothing matches the query keywords', async () => {
    const a = candidate({ id: 'a', name: 'Alpha', description: 'first' });
    const b = candidate({ id: 'b', name: 'Beta', description: 'second' });

    const provider = new MockMealSuggestionProvider();
    const result = await provider.suggest({ query: 'zzzznomatch', candidates: [a, b] });

    expect(result.map((r) => r.recipeId)).toEqual(['a', 'b']);
  });

  it('never picks more than 3 candidates', async () => {
    const candidates = ['a', 'b', 'c', 'd', 'e'].map((id) => candidate({ id, name: id }));
    const provider = new MockMealSuggestionProvider();
    const result = await provider.suggest({ query: 'dinner', candidates });

    expect(result.length).toBeLessThanOrEqual(3);
  });
});
