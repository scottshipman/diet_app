import { buildMicronutrientGrid, MICRONUTRIENT_GRID } from '../micronutrients';
import type { NutrientProfile } from '../types';

function profile(overrides: Partial<NutrientProfile> = {}): NutrientProfile {
  return {
    calories: 2000,
    sodiumMg: 1500,
    potassiumMg: 2000,
    phosphorusMg: 800,
    saturatedFatG: 10,
    transFatG: 0,
    addedSugarG: 10,
    fiberG: 20,
    proteinG: 60,
    omega3G: 1,
    carbsG: 200,
    fatG: 60,
    ironMg: 10,
    vitaminDMcg: 10,
    calciumMg: 700,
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

describe('buildMicronutrientGrid', () => {
  it('returns exactly the 4 fixed grid nutrients, in order', () => {
    const grid = buildMicronutrientGrid(profile(), []);
    expect(grid.map((g) => g.nutrient)).toEqual(MICRONUTRIENT_GRID.map((g) => g.nutrient));
  });

  it('falls back to the general DRI reference when no active condition governs the nutrient (iron/vitaminD/calcium always, potassium with no CKD)', () => {
    const grid = buildMicronutrientGrid(profile({ ironMg: 9, potassiumMg: 2000 }), ['hypertension']);

    const iron = grid.find((g) => g.nutrient === 'ironMg')!;
    expect(iron.fromConditionRule).toBe(false);
    expect(iron.limit).toBe(18); // NIH ODS general reference
    expect(iron.percentOfLimit).toBeCloseTo(9 / 18);
    expect(iron.status).toBe('caution'); // 50% < 75% adequacy threshold

    const potassium = grid.find((g) => g.nutrient === 'potassiumMg')!;
    expect(potassium.fromConditionRule).toBe(false);
    expect(potassium.limit).toBe(2600);
  });

  it('uses the active condition rule (not the general DRI value) when one governs the nutrient — CKD potassium ceiling', () => {
    // CKD's potassium ceiling is 2500mg, stricter/different from the
    // general 2600mg DRI adequate-intake reference used above.
    const grid = buildMicronutrientGrid(profile({ potassiumMg: 2700 }), ['ckd']);

    const potassium = grid.find((g) => g.nutrient === 'potassiumMg')!;
    expect(potassium.fromConditionRule).toBe(true);
    expect(potassium.limit).toBe(2500);
    expect(potassium.status).toBe('conflict'); // 2700 > 2500 ceiling
    expect(potassium.source).toMatch(/exceeds/);
  });

  it('a general-DRI floor shortfall is capped at "caution", never "conflict"', () => {
    const grid = buildMicronutrientGrid(profile({ calciumMg: 0 }), []);
    const calcium = grid.find((g) => g.nutrient === 'calciumMg')!;
    expect(calcium.status).toBe('caution');
  });

  it('marks a general-DRI floor as "fits" once the adequacy threshold is met', () => {
    const grid = buildMicronutrientGrid(profile({ vitaminDMcg: 15 }), []);
    const vitaminD = grid.find((g) => g.nutrient === 'vitaminDMcg')!;
    expect(vitaminD.status).toBe('fits');
  });
});
