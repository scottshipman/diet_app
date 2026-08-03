jest.mock('../signedFetch', () => ({
  signedGet: jest.fn(),
}));

import { signedGet } from '../signedFetch';
import { RealNutrientDataProvider } from '../RealNutrientDataProvider';

const mockedSignedGet = signedGet as jest.Mock;

describe('RealNutrientDataProvider', () => {
  const provider = new RealNutrientDataProvider();

  beforeEach(() => {
    mockedSignedGet.mockReset();
  });

  describe('searchFoods', () => {
    it('maps fdcId/description onto FoodSummary id/name', async () => {
      mockedSignedGet.mockResolvedValue({
        ok: true,
        json: async () => ({
          results: [
            { fdcId: 123, description: 'CHICKEN BREAST' },
            { fdcId: 456, description: 'GREEK YOGURT' },
          ],
        }),
      });

      const results = await provider.searchFoods('chicken');

      expect(results).toEqual([
        { id: '123', name: 'CHICKEN BREAST' },
        { id: '456', name: 'GREEK YOGURT' },
      ]);
      expect(mockedSignedGet).toHaveBeenCalledWith('/usda/search', { query: 'chicken' });
    });

    it('throws on a non-OK response rather than returning a fabricated empty list', async () => {
      mockedSignedGet.mockResolvedValue({ ok: false, status: 500 });

      await expect(provider.searchFoods('chicken')).rejects.toThrow('USDA search request failed: 500');
    });

    it('throws on a malformed response shape rather than crashing on undefined', async () => {
      mockedSignedGet.mockResolvedValue({
        ok: true,
        json: async () => ({ results: [{ fdcId: '123', description: 'CHICKEN BREAST' }] }),
      });

      await expect(provider.searchFoods('chicken')).rejects.toThrow('not in the expected shape');
    });
  });

  describe('getNutrientProfile', () => {
    it('maps the backend food response onto FoodWithNutrients', async () => {
      const profile = {
        calories: 165,
        sodiumMg: 433,
        potassiumMg: 0,
        phosphorusMg: 0,
        saturatedFatG: 4.58,
        transFatG: 0,
        addedSugarG: 0,
        fiberG: 0,
        proteinG: 20.42,
        omega3G: 0,
        carbsG: 1.06,
        fatG: 8.1,
        ironMg: 0.38,
        vitaminDMcg: 0,
        calciumMg: 158,
        zincMg: 0.9,
        biotinMcg: 0,
        vitaminAMcg: 6,
        vitaminCMg: 0,
        vitaminKMcg: 0.3,
        vitaminB12Mcg: 0.3,
        vitaminB6Mg: 0.6,
        folateMcg: 4,
        magnesiumMg: 25,
        riboflavinMg: 0.1,
        niacinMg: 10.9,
        containsArtificialDyes: false,
        containsArtificialPreservatives: false,
        containsAlcohol: false,
      };
      mockedSignedGet.mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ fdcId: 2187885, description: 'CHICKEN BREAST', profile }),
      });

      const food = await provider.getNutrientProfile('2187885');

      expect(food).toEqual({ id: '2187885', name: 'CHICKEN BREAST', profile });
      expect(mockedSignedGet).toHaveBeenCalledWith('/usda/food/2187885');
    });

    it('throws on a malformed profile (missing fields) rather than crashing or silently rendering undefined', async () => {
      mockedSignedGet.mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ fdcId: 2187885, description: 'CHICKEN BREAST', profile: { calories: 165 } }),
      });

      await expect(provider.getNutrientProfile('2187885')).rejects.toThrow('not in the expected shape');
    });

    it('returns null on a 404 rather than throwing or fabricating a food', async () => {
      mockedSignedGet.mockResolvedValue({ ok: false, status: 404 });

      const food = await provider.getNutrientProfile('999999');

      expect(food).toBeNull();
    });

    it('throws on a non-404 error response', async () => {
      mockedSignedGet.mockResolvedValue({ ok: false, status: 502 });

      await expect(provider.getNutrientProfile('123')).rejects.toThrow('USDA food detail request failed: 502');
    });
  });
});
