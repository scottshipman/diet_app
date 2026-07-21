import { buildTrackerRecap } from '../recap';
import { evaluateNutrientProfile } from '../evaluator';
import { buildMicronutrientGrid } from '../micronutrients';
import type { NutrientProfile } from '../types';

function profile(overrides: Partial<NutrientProfile> = {}): NutrientProfile {
  return {
    calories: 1800,
    sodiumMg: 1000,
    potassiumMg: 2000,
    phosphorusMg: 800,
    saturatedFatG: 8,
    transFatG: 0,
    addedSugarG: 10,
    fiberG: 20,
    proteinG: 60,
    omega3G: 1,
    carbsG: 200,
    fatG: 60,
    ironMg: 15,
    vitaminDMcg: 12,
    calciumMg: 900,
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

describe('buildTrackerRecap', () => {
  it('returns a generic prompt when there are no active conditions', () => {
    const evaluation = evaluateNutrientProfile(profile(), []);
    const grid = buildMicronutrientGrid(profile(), []);
    const recap = buildTrackerRecap(evaluation, grid, new Map(), 'today');
    expect(recap).toMatch(/Add your conditions/);
  });

  it('names the specific condition and fact when a ceiling is exceeded', () => {
    const over = profile({ sodiumMg: 3000 });
    const evaluation = evaluateNutrientProfile(over, ['hypertension']);
    const grid = buildMicronutrientGrid(over, ['hypertension']);
    const names = new Map([['hypertension', 'Hypertension']] as const);

    const recap = buildTrackerRecap(evaluation, grid, names, 'today');

    expect(recap).toMatch(/over a Hypertension limit today/);
    expect(recap).toMatch(/3000/);
  });

  it('reports "within every active condition\'s thresholds" when nothing is flagged', () => {
    const clean = profile({ sodiumMg: 500 });
    const evaluation = evaluateNutrientProfile(clean, ['hypertension']);
    const grid = buildMicronutrientGrid(clean, ['hypertension']);
    const names = new Map([['hypertension', 'Hypertension']] as const);

    const recap = buildTrackerRecap(evaluation, grid, names, 'this week');

    expect(recap).toMatch(/within every active condition's thresholds this week/);
  });

  it('appends a low general-DRI micronutrient callout when one is in caution', () => {
    const lowIron = profile({ sodiumMg: 500, ironMg: 3 });
    const evaluation = evaluateNutrientProfile(lowIron, ['hypertension']);
    const grid = buildMicronutrientGrid(lowIron, ['hypertension']);
    const names = new Map([['hypertension', 'Hypertension']] as const);

    const recap = buildTrackerRecap(evaluation, grid, names, 'this week');

    expect(recap).toMatch(/iron intake has averaged/);
  });
});
