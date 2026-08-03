jest.mock('../signedFetch', () => ({
  signedPost: jest.fn(),
}));

import { signedPost } from '../signedFetch';
import { RealMealSuggestionProvider } from '../RealMealSuggestionProvider';
import type { MealSuggestionRequest } from '../../MealSuggestionProvider';

const mockedSignedPost = signedPost as jest.Mock;

describe('RealMealSuggestionProvider', () => {
  let provider: RealMealSuggestionProvider;
  const request: MealSuggestionRequest = {
    query: 'something for dinner that will not blow my sodium budget',
    candidates: [
      {
        id: 'low-sodium-chicken-soup',
        name: 'Low-Sodium Chicken Soup',
        mealType: 'lunch',
        description: 'Homemade chicken soup with no added salt.',
        facts: [{ label: 'Hypertension', status: 'fits', detail: '10% of your sodium limit', evidenceStrength: 'strong' }],
        timeBand: '30_to_60',
        equipment: ['stovetop'],
      },
    ],
  };

  beforeEach(() => {
    provider = new RealMealSuggestionProvider();
    mockedSignedPost.mockReset();
  });

  it('returns the picks when every recipe id is within the sent candidate list', async () => {
    mockedSignedPost.mockResolvedValue({
      ok: true,
      json: async () => ({ picks: [{ recipeId: 'low-sodium-chicken-soup', reason: 'Low in sodium.' }] }),
    });

    const result = await provider.suggest(request);

    expect(result).toEqual([{ recipeId: 'low-sodium-chicken-soup', reason: 'Low in sodium.' }]);
    expect(mockedSignedPost).toHaveBeenCalledWith('/suggest', request);
  });

  it('throws on a non-OK response rather than fabricating a suggestion', async () => {
    mockedSignedPost.mockResolvedValue({ ok: false, status: 502 });

    await expect(provider.suggest(request)).rejects.toThrow('Suggestion request failed: 502');
  });

  it('throws on a malformed response shape rather than crashing on undefined', async () => {
    mockedSignedPost.mockResolvedValue({
      ok: true,
      json: async () => ({ picks: [{ recipeId: 'low-sodium-chicken-soup' }] }),
    });

    await expect(provider.suggest(request)).rejects.toThrow('not in the expected shape');
  });

  it('throws when the response names a recipe id outside the candidate list sent', async () => {
    mockedSignedPost.mockResolvedValue({
      ok: true,
      json: async () => ({ picks: [{ recipeId: 'a-recipe-that-does-not-exist', reason: 'Fabricated.' }] }),
    });

    await expect(provider.suggest(request)).rejects.toThrow('outside the pre-filtered candidate list');
  });
});
