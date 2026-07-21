import { inferIngredientFlags } from '../ingredientFlags';

describe('inferIngredientFlags', () => {
  it('detects an artificial dye by common label name', () => {
    const flags = inferIngredientFlags('SUGAR, WATER, RED 40, CITRIC ACID');
    expect(flags.containsArtificialDyes).toBe(true);
    expect(flags.containsArtificialPreservatives).toBe(false);
    expect(flags.containsAlcohol).toBe(false);
  });

  it('detects an artificial preservative by common label name', () => {
    const flags = inferIngredientFlags('Enriched flour, soybean oil, BHT (preservative)');
    expect(flags.containsArtificialPreservatives).toBe(true);
    expect(flags.containsArtificialDyes).toBe(false);
  });

  it('detects alcohol content by common label name', () => {
    const flags = inferIngredientFlags('Chocolate, cream, rum, sugar');
    expect(flags.containsAlcohol).toBe(true);
  });

  it('is case-insensitive', () => {
    const flags = inferIngredientFlags('contains Yellow #5 and Sodium Benzoate');
    expect(flags.containsArtificialDyes).toBe(true);
    expect(flags.containsArtificialPreservatives).toBe(true);
  });

  it('defaults every flag false for a clean ingredient list', () => {
    const flags = inferIngredientFlags('Water, wheat flour, salt, yeast');
    expect(flags).toEqual({
      containsArtificialDyes: false,
      containsArtificialPreservatives: false,
      containsAlcohol: false,
    });
  });

  it('defaults every flag false when ingredients text is absent', () => {
    expect(inferIngredientFlags(undefined)).toEqual({
      containsArtificialDyes: false,
      containsArtificialPreservatives: false,
      containsAlcohol: false,
    });
    expect(inferIngredientFlags(null)).toEqual({
      containsArtificialDyes: false,
      containsArtificialPreservatives: false,
      containsAlcohol: false,
    });
  });
});
