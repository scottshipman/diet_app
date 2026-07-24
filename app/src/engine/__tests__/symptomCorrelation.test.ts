import { buildSymptomCorrelationNote, evaluateSymptomCorrelations } from '../symptomCorrelation';
import type { GroupedSymptomNutrientCorrelation, NutrientProfile, SymptomMapping } from '../types';
import type { NutrientReferenceValue } from '../../content';

function profile(overrides: Partial<NutrientProfile> = {}): NutrientProfile {
  return {
    calories: 2000,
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

const SYMPTOM_NAMES = new Map([
  ['persistent-fatigue', 'Persistent fatigue'],
  ['restless-legs', 'Restless legs'],
  ['excessive-thirst-frequent-urination', 'Excessive thirst / frequent urination'],
  ['chronic-constipation', 'Chronic constipation'],
  ['swelling-edema', 'Swelling / edema'],
]);

const MAPPINGS: SymptomMapping[] = [
  {
    symptomId: 'persistent-fatigue',
    isRedFlag: false,
    nutrientRules: [{ nutrient: 'ironMg', direction: 'floor', evidenceStrength: 'strong' }],
    requiresData: [],
  },
  {
    symptomId: 'restless-legs',
    isRedFlag: false,
    nutrientRules: [{ nutrient: 'ironMg', direction: 'floor', evidenceStrength: 'moderate' }],
    requiresData: [],
  },
  {
    symptomId: 'excessive-thirst-frequent-urination',
    isRedFlag: true,
    nutrientRules: [],
    requiresData: [],
  },
  {
    symptomId: 'chronic-constipation',
    isRedFlag: false,
    nutrientRules: [{ nutrient: 'fiberG', direction: 'floor', evidenceStrength: 'strong' }],
    requiresData: [{ label: 'Fluids', reason: 'Not tracked by this app.' }],
  },
  {
    symptomId: 'swelling-edema',
    isRedFlag: false,
    nutrientRules: [{ nutrient: 'sodiumMg', direction: 'ceiling', evidenceStrength: 'moderate' }],
    requiresData: [],
  },
];

const REFERENCE_VALUES: Partial<Record<string, NutrientReferenceValue>> = {
  ironMg: { dailyTarget: 18, adequacyThresholdPct: 0.75, source: 'test' },
  fiberG: { dailyTarget: 28, adequacyThresholdPct: 0.75, source: 'test' },
  sodiumMg: { dailyTarget: 2300, adequacyThresholdPct: 1.0, direction: 'ceiling', source: 'test' },
};

describe('evaluateSymptomCorrelations', () => {
  it('routes a red-flag symptom to redFlags with no nutrient evaluation', () => {
    const result = evaluateSymptomCorrelations(
      profile(),
      ['excessive-thirst-frequent-urination'],
      SYMPTOM_NAMES,
      MAPPINGS,
      REFERENCE_VALUES,
    );

    expect(result.redFlags).toEqual([
      { symptomId: 'excessive-thirst-frequent-urination', symptomName: 'Excessive thirst / frequent urination' },
    ]);
    expect(result.nutrientCorrelations).toEqual([]);
  });

  it('computes a "caution" floor correlation when intake is below the adequacy threshold', () => {
    const result = evaluateSymptomCorrelations(
      profile({ ironMg: 3 }), // 3/18 = 16.7%, well under 75%
      ['persistent-fatigue'],
      SYMPTOM_NAMES,
      MAPPINGS,
      REFERENCE_VALUES,
    );

    expect(result.nutrientCorrelations).toHaveLength(1);
    const [iron] = result.nutrientCorrelations;
    expect(iron.nutrient).toBe('ironMg');
    expect(iron.status).toBe('caution');
    expect(iron.relatedSymptomNames).toEqual(['Persistent fatigue']);
    expect(iron.fact).toMatch(/17%/);
  });

  it('rounds a floating-point-imprecise summed value to 1 decimal place in the fact string', () => {
    const summedIron = Array(7).fill(1.0347).reduce((a, b) => a + b, 0);
    expect(Number.isInteger(summedIron * 10)).toBe(false); // sanity: this really is float-imprecise

    const result = evaluateSymptomCorrelations(
      profile({ ironMg: summedIron }),
      ['persistent-fatigue'],
      SYMPTOM_NAMES,
      MAPPINGS,
      REFERENCE_VALUES,
    );

    const [iron] = result.nutrientCorrelations;
    expect(iron.value).toBe(summedIron); // full precision preserved for real math
    expect(iron.fact).toContain('7.2 of'); // display rounded to 1 decimal
  });

  it('computes "fits" when intake is at/above the adequacy threshold', () => {
    const result = evaluateSymptomCorrelations(
      profile({ ironMg: 16 }), // 16/18 = 88.9%, above 75%
      ['persistent-fatigue'],
      SYMPTOM_NAMES,
      MAPPINGS,
      REFERENCE_VALUES,
    );

    expect(result.nutrientCorrelations[0].status).toBe('fits');
  });

  it('groups multiple symptoms naming the same nutrient into one row, using the weakest evidence tier', () => {
    const result = evaluateSymptomCorrelations(
      profile({ ironMg: 3 }),
      ['persistent-fatigue', 'restless-legs'],
      SYMPTOM_NAMES,
      MAPPINGS,
      REFERENCE_VALUES,
    );

    expect(result.nutrientCorrelations).toHaveLength(1);
    const [iron] = result.nutrientCorrelations;
    expect(iron.relatedSymptomNames).toEqual(['Persistent fatigue', 'Restless legs']);
    // persistent-fatigue is "strong", restless-legs is "moderate" — moderate is the weaker (more hedged) tier.
    expect(iron.evidenceStrength).toBe('moderate');
  });

  it('surfaces requiresData entries as not-evaluated, separate from real correlations', () => {
    const result = evaluateSymptomCorrelations(
      profile(),
      ['chronic-constipation'],
      SYMPTOM_NAMES,
      MAPPINGS,
      REFERENCE_VALUES,
    );

    expect(result.notEvaluated).toEqual([
      { symptomId: 'chronic-constipation', symptomName: 'Chronic constipation', label: 'Fluids', reason: 'Not tracked by this app.' },
    ]);
    // Fiber itself is still a real evaluated correlation.
    expect(result.nutrientCorrelations.some((c) => c.nutrient === 'fiberG')).toBe(true);
  });

  it('computes a ceiling direction correlation the opposite way from a floor (caution when at/above the limit)', () => {
    const overLimit = evaluateSymptomCorrelations(
      profile({ sodiumMg: 2400 }),
      ['swelling-edema'],
      SYMPTOM_NAMES,
      MAPPINGS,
      REFERENCE_VALUES,
    );
    expect(overLimit.nutrientCorrelations[0].status).toBe('caution');

    const underLimit = evaluateSymptomCorrelations(
      profile({ sodiumMg: 1000 }),
      ['swelling-edema'],
      SYMPTOM_NAMES,
      MAPPINGS,
      REFERENCE_VALUES,
    );
    expect(underLimit.nutrientCorrelations[0].status).toBe('fits');
  });

  it('never produces a "conflict" status for any correlation, floor or ceiling', () => {
    const extreme = evaluateSymptomCorrelations(
      profile({ ironMg: 0, sodiumMg: 100_000 }),
      ['persistent-fatigue', 'swelling-edema'],
      SYMPTOM_NAMES,
      MAPPINGS,
      REFERENCE_VALUES,
    );

    expect(extreme.nutrientCorrelations.every((c) => c.status === 'fits' || c.status === 'caution')).toBe(true);
  });

  it('ignores a logged symptom id with no mapping entry, rather than throwing', () => {
    const result = evaluateSymptomCorrelations(profile(), ['not-a-real-symptom'], SYMPTOM_NAMES, MAPPINGS, REFERENCE_VALUES);

    expect(result.redFlags).toEqual([]);
    expect(result.nutrientCorrelations).toEqual([]);
    expect(result.notEvaluated).toEqual([]);
  });

  it('returns everything empty when no symptoms are logged', () => {
    const result = evaluateSymptomCorrelations(profile(), [], SYMPTOM_NAMES, MAPPINGS, REFERENCE_VALUES);

    expect(result).toEqual({ redFlags: [], nutrientCorrelations: [], notEvaluated: [] });
  });
});

describe('buildSymptomCorrelationNote', () => {
  function correlation(overrides: Partial<GroupedSymptomNutrientCorrelation> = {}): GroupedSymptomNutrientCorrelation {
    return {
      nutrient: 'ironMg',
      label: 'Iron',
      direction: 'floor',
      value: 7.2,
      limit: 18,
      percentOfLimit: 0.4,
      status: 'caution',
      evidenceStrength: 'strong',
      fact: 'Iron intake has averaged 40% of the typical adequate range (7.2 of 18)',
      relatedSymptomNames: ['Persistent fatigue'],
      ...overrides,
    };
  }

  it('returns null when there are no noteworthy ("caution") correlations', () => {
    expect(buildSymptomCorrelationNote([correlation({ status: 'fits' })])).toBeNull();
    expect(buildSymptomCorrelationNote([])).toBeNull();
  });

  it('builds a sentence naming the fact and the related symptom, plus the mandatory clinician-referral line', () => {
    const note = buildSymptomCorrelationNote([correlation()]);

    expect(note).toBe(
      'Iron intake has averaged 40% of the typical adequate range (7.2 of 18), which may relate to your logged Persistent fatigue. Persistent or severe symptoms are worth discussing with a healthcare provider.',
    );
  });

  it('hedges weak-evidence correlations with "Some evidence suggests"', () => {
    const note = buildSymptomCorrelationNote([correlation({ evidenceStrength: 'weak' })]);

    expect(note).toBe(
      'Some evidence suggests iron intake has averaged 40% of the typical adequate range (7.2 of 18), which may relate to your logged Persistent fatigue. Persistent or severe symptoms are worth discussing with a healthcare provider.',
    );
  });

  it('combines multiple noteworthy correlations into multiple sentences with a single closing referral line', () => {
    const note = buildSymptomCorrelationNote([
      correlation({ nutrient: 'ironMg', label: 'Iron', fact: 'Iron fact A' }),
      correlation({ nutrient: 'fiberG', label: 'Fiber', fact: 'Fiber fact B', relatedSymptomNames: ['Chronic constipation'] }),
    ]);

    expect(note).toBe(
      'Iron fact A, which may relate to your logged Persistent fatigue. Fiber fact B, which may relate to your logged Chronic constipation. Persistent or severe symptoms are worth discussing with a healthcare provider.',
    );
  });

  it('names every related symptom when several map to the same nutrient', () => {
    const note = buildSymptomCorrelationNote([
      correlation({ relatedSymptomNames: ['Persistent fatigue', 'Restless legs'] }),
    ]);

    expect(note).toContain('your logged Persistent fatigue, Restless legs');
  });
});
