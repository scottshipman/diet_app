import { computeMacroBreakdown, EMPTY_NUTRIENT_PROFILE, scaleNutrientProfile, sumNutrientProfiles } from '../aggregate';
import type { NutrientProfile } from '../types';

function profile(overrides: Partial<NutrientProfile> = {}): NutrientProfile {
  return {
    calories: 200,
    sodiumMg: 100,
    potassiumMg: 200,
    phosphorusMg: 100,
    saturatedFatG: 1,
    transFatG: 0,
    addedSugarG: 0,
    fiberG: 2,
    proteinG: 5,
    omega3G: 0.1,
    carbsG: 20,
    fatG: 5,
    ironMg: 2,
    vitaminDMcg: 2,
    calciumMg: 100,
    zincMg: 1,
    biotinMcg: 1,
    vitaminAMcg: 1,
    vitaminCMg: 1,
    vitaminKMcg: 1,
    vitaminB12Mcg: 1,
    vitaminB6Mg: 1,
    folateMcg: 1,
    magnesiumMg: 1,
    riboflavinMg: 1,
    niacinMg: 1,
    containsArtificialDyes: false,
    containsArtificialPreservatives: false,
    containsAlcohol: false,
    ...overrides,
  };
}

describe('sumNutrientProfiles', () => {
  it('returns the empty profile for an empty list', () => {
    expect(sumNutrientProfiles([])).toEqual(EMPTY_NUTRIENT_PROFILE);
  });

  it('sums every numeric field across profiles', () => {
    const a = profile({ calories: 200, sodiumMg: 100, ironMg: 2 });
    const b = profile({ calories: 300, sodiumMg: 400, ironMg: 3 });

    const total = sumNutrientProfiles([a, b]);

    expect(total.calories).toBe(500);
    expect(total.sodiumMg).toBe(500);
    expect(total.ironMg).toBe(5);
  });

  it('ORs boolean flags rather than summing them', () => {
    const withAlcohol = profile({ containsAlcohol: true });
    const withoutAlcohol = profile({ containsAlcohol: false });

    const total = sumNutrientProfiles([withoutAlcohol, withAlcohol, withoutAlcohol]);

    expect(total.containsAlcohol).toBe(true);
  });

  it('a single-entry sum equals that entry (identity via EMPTY_NUTRIENT_PROFILE)', () => {
    const only = profile({ calories: 417, proteinG: 12.5 });
    expect(sumNutrientProfiles([only])).toEqual(only);
  });
});

describe('scaleNutrientProfile', () => {
  it('scales every numeric field by the given factor', () => {
    const base = profile({ calories: 400, proteinG: 20, sodiumMg: 600 });
    const scaled = scaleNutrientProfile(base, 1.5);

    expect(scaled.calories).toBe(600);
    expect(scaled.proteinG).toBe(30);
    expect(scaled.sodiumMg).toBe(900);
  });

  it('leaves boolean flags unaffected by scale', () => {
    const base = profile({ containsAlcohol: true });
    const scaled = scaleNutrientProfile(base, 0.5);
    expect(scaled.containsAlcohol).toBe(true);
  });

  it('scaling by 1/7 supports the weekly rolling-average evaluation semantics', () => {
    const weekTotal = profile({ sodiumMg: 16100 }); // 7 days averaging 2300mg/day
    const averageDay = scaleNutrientProfile(weekTotal, 1 / 7);
    expect(averageDay.sodiumMg).toBeCloseTo(2300);
  });
});

describe('computeMacroBreakdown', () => {
  it('splits calories into protein/carbs/fat percentages summing to ~100%', () => {
    // 20g protein (80 kcal), 20g carbs (80 kcal), 5g fat (45 kcal) = 205 kcal of macros
    const p = profile({ proteinG: 20, carbsG: 20, fatG: 5, fiberG: 6, calories: 210 });
    const breakdown = computeMacroBreakdown(p);

    expect(breakdown.proteinPct + breakdown.carbsPct + breakdown.fatPct).toBeCloseTo(1);
    expect(breakdown.proteinPct).toBeCloseTo(80 / 205);
    expect(breakdown.carbsPct).toBeCloseTo(80 / 205);
    expect(breakdown.fatPct).toBeCloseTo(45 / 205);
  });

  it('reports fiber as a plain gram figure, not folded into the percentage split', () => {
    const p = profile({ proteinG: 10, carbsG: 10, fatG: 10, fiberG: 8 });
    const breakdown = computeMacroBreakdown(p);
    expect(breakdown.fiberG).toBe(8);
  });

  it('does not divide by zero when every macro is zero (e.g. no entries logged yet)', () => {
    const breakdown = computeMacroBreakdown(EMPTY_NUTRIENT_PROFILE);
    expect(breakdown.proteinPct).toBe(0);
    expect(breakdown.carbsPct).toBe(0);
    expect(breakdown.fatPct).toBe(0);
  });
});
