import { evaluateNutrientProfile, findWorstRuleEvaluation } from '../evaluator';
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

describe('evaluateNutrientProfile', () => {
  it('returns "fits" for a single condition when every evaluable rule is well within limits', () => {
    const result = evaluateNutrientProfile(profile({ sodiumMg: 100 }), ['hypertension']);

    expect(result.perCondition).toHaveLength(1);
    const [hypertension] = result.perCondition;
    expect(hypertension.conditionId).toBe('hypertension');
    expect(hypertension.status).toBe('fits');
    expect(result.hasConflict).toBe(false);
    expect(result.hasCaution).toBe(false);

    // Acceptance criterion: every rule evaluation carries a specific
    // numeric fact, never a bare flag.
    const sodiumRule = hypertension.ruleEvaluations.find((r) => r.ruleId === 'hypertension_sodium_ceiling');
    expect(sodiumRule).toBeDefined();
    expect(sodiumRule?.fact).toMatch(/100/);
    expect(sodiumRule?.value).toBe(100);
    expect(sodiumRule?.limit).toBe(2300);
  });

  it('returns "conflict" for a single condition when a ceiling is exceeded outright', () => {
    // Restaurant ramen bowl-strength sodium: 3600mg > hypertension's 2300mg daily limit.
    const result = evaluateNutrientProfile(profile({ sodiumMg: 3600 }), ['hypertension']);

    const [hypertension] = result.perCondition;
    expect(hypertension.status).toBe('conflict');
    expect(result.hasConflict).toBe(true);

    const sodiumRule = hypertension.ruleEvaluations.find((r) => r.ruleId === 'hypertension_sodium_ceiling');
    expect(sodiumRule?.status).toBe('conflict');
    expect(sodiumRule?.fact).toMatch(/exceeds/);
    expect(sodiumRule?.percentOfLimit).toBeCloseTo(3600 / 2300);
  });

  it('returns "caution" (not "conflict") for a ceiling rule approaching but not exceeding the limit', () => {
    // 80% of hypertension's 2300mg sodium limit exactly hits the caution threshold.
    const result = evaluateNutrientProfile(profile({ sodiumMg: 2300 * 0.8 }), ['hypertension']);

    expect(result.perCondition[0].status).toBe('caution');
    expect(result.hasConflict).toBe(false);
  });

  it('surfaces a genuine multi-condition conflict without collapsing to one answer (diabetes + CKD)', () => {
    // Canned chicken noodle soup: low added sugar (fits diabetes's ceiling)
    // but sodium (2106mg) exceeds CKD's 2000mg ceiling. Per PRD Story 2's
    // own example, both facts must surface explicitly and independently.
    const soup = profile({ sodiumMg: 2106, addedSugarG: 2, potassiumMg: 210, phosphorusMg: 150 });
    const result = evaluateNutrientProfile(soup, ['type2_diabetes', 'ckd']);

    expect(result.perCondition).toHaveLength(2);
    const diabetes = result.perCondition.find((c) => c.conditionId === 'type2_diabetes');
    const ckd = result.perCondition.find((c) => c.conditionId === 'ckd');

    expect(diabetes?.status).toBe('fits');
    expect(ckd?.status).toBe('conflict');

    const ckdSodiumRule = ckd?.ruleEvaluations.find((r) => r.ruleId === 'ckd_sodium_ceiling');
    expect(ckdSodiumRule?.status).toBe('conflict');
    expect(ckdSodiumRule?.value).toBe(2106);

    // Both conditions' results are present in the same call — never
    // silently resolved to a single condition's answer.
    expect(result.hasConflict).toBe(true);
  });

  it('never returns "conflict" for a floor rule, only "fits" or "caution"', () => {
    const zeroFiber = profile({ fiberG: 0 });
    const result = evaluateNutrientProfile(zeroFiber, ['hyperlipidemia']);

    const fiberRule = result.perCondition[0].ruleEvaluations.find((r) => r.ruleId === 'hyperlipidemia_fiber_floor');
    expect(fiberRule?.status).toBe('caution');
    expect(fiberRule?.status).not.toBe('conflict');
  });

  it('marks a floor rule "fits" once a meaningful fraction of the daily target is met', () => {
    // 20% of hyperlipidemia's 28g fiber target clears the 15% meaningful-contribution threshold.
    const result = evaluateNutrientProfile(profile({ fiberG: 28 * 0.2 }), ['hyperlipidemia']);
    const fiberRule = result.perCondition[0].ruleEvaluations.find((r) => r.ruleId === 'hyperlipidemia_fiber_floor');
    expect(fiberRule?.status).toBe('fits');
  });

  it('evaluates flag rules based on boolean presence, defaulting to the configured status', () => {
    const withAlcohol = profile({ containsAlcohol: true });
    const withoutAlcohol = profile({ containsAlcohol: false });

    const withResult = evaluateNutrientProfile(withAlcohol, ['nafld']);
    const withoutResult = evaluateNutrientProfile(withoutAlcohol, ['nafld']);

    const alcoholRuleWith = withResult.perCondition[0].ruleEvaluations.find((r) => r.ruleId === 'nafld_alcohol_flag');
    const alcoholRuleWithout = withoutResult.perCondition[0].ruleEvaluations.find(
      (r) => r.ruleId === 'nafld_alcohol_flag'
    );

    expect(alcoholRuleWith?.status).toBe('conflict');
    expect(alcoholRuleWithout?.status).toBe('fits');
  });

  it('marks requires_data rules as "not_evaluated" and excludes them from the condition-level rollup', () => {
    // Every other type2_diabetes rule fits, so the presence of the
    // not-evaluated carb-consistency pattern rule should not drag the
    // overall status down.
    const result = evaluateNutrientProfile(profile({ addedSugarG: 0 }), ['type2_diabetes']);
    const diabetes = result.perCondition[0];

    const patternRule = diabetes.ruleEvaluations.find((r) => r.ruleId === 'diabetes_carb_consistency_pattern');
    expect(patternRule?.status).toBe('not_evaluated');
    expect(patternRule?.fact).toMatch(/not evaluated/);
    expect(diabetes.status).toBe('fits');
  });

  it('evaluates every rule for CKD, including deferring its body-weight-dependent protein rule', () => {
    const result = evaluateNutrientProfile(
      profile({ sodiumMg: 500, potassiumMg: 500, phosphorusMg: 300 }),
      ['ckd']
    );
    const ckd = result.perCondition[0];

    expect(ckd.ruleEvaluations).toHaveLength(4); // sodium, potassium, phosphorus ceilings + requires_data protein
    const proteinRule = ckd.ruleEvaluations.find((r) => r.ruleId === 'ckd_staged_protein_guidance');
    expect(proteinRule?.status).toBe('not_evaluated');
    expect(ckd.status).toBe('fits');
  });

  it('rounds a floating-point-imprecise summed value to 1 decimal place in the fact string, without touching the raw `value` field', () => {
    // 7 additions of 8.0457 (a plausible repeated-day protein sum) lands
    // on a classic binary-float artifact — assert it directly rather than
    // hardcoding the exact garbage digits, so this test still means
    // something if JS's float behavior ever differs.
    const summedProtein = Array(7).fill(8.0457).reduce((a, b) => a + b, 0);
    expect(Number.isInteger(summedProtein * 10)).toBe(false); // sanity: this really is float-imprecise

    const result = evaluateNutrientProfile(profile({ proteinG: summedProtein }), ['adhd']);
    const adhd = result.perCondition[0];
    const proteinRule = adhd.ruleEvaluations.find((r) => r.ruleId === 'adhd_protein_floor');

    expect(proteinRule?.value).toBe(summedProtein); // full precision preserved for real math
    expect(proteinRule?.fact).toContain('56.3 is'); // display rounded to 1 decimal
    expect(proteinRule?.fact).not.toContain('56.31999999999999');
  });
});

describe('findWorstRuleEvaluation', () => {
  it("picks the flagged floor rule (fiber) over a merely high-but-fine ceiling rule (saturated fat) — owner-reported bug, fixed 2026-07-28", () => {
    // Reproduces the exact report: "stayed well within limits for saturated
    // fat, but low on fiber" — saturated fat's percentOfLimit (0.79) is
    // numerically higher than fiber's (0.05), but saturated fat's status is
    // still "fits" (below hyperlipidemia's 0.8 cautionAbovePct) while
    // fiber's is "caution". The old buggy comparator sorted every
    // non-not_evaluated rule by raw percentOfLimit descending and would
    // have picked saturated fat anyway.
    const result = evaluateNutrientProfile(
      profile({ saturatedFatG: 13 * 0.79, transFatG: 0, fiberG: 28 * 0.05 }),
      ['hyperlipidemia']
    );
    const hyperlipidemia = result.perCondition[0];
    expect(hyperlipidemia.status).toBe('caution');

    const worst = findWorstRuleEvaluation(hyperlipidemia);
    expect(worst?.ruleId).toBe('hyperlipidemia_fiber_floor');
    expect(worst?.status).toBe('caution');
  });

  it('ranks a conflict-status rule above a caution-status rule regardless of percentOfLimit magnitude', () => {
    // CKD sodium blown well past its ceiling (conflict) alongside its
    // deferred protein rule (not_evaluated, excluded) — conflict must win
    // even against a hypothetically larger caution percentOfLimit elsewhere.
    const result = evaluateNutrientProfile(
      profile({ sodiumMg: 2000 * 1.5, potassiumMg: 2500 * 0.85, phosphorusMg: 1000 * 0.5 }),
      ['ckd']
    );
    const ckd = result.perCondition[0];
    expect(ckd.status).toBe('conflict');

    const worst = findWorstRuleEvaluation(ckd);
    expect(worst?.ruleId).toBe('ckd_sodium_ceiling');
    expect(worst?.status).toBe('conflict');
  });

  it('returns undefined when every rule fits', () => {
    const result = evaluateNutrientProfile(profile({ sodiumMg: 100 }), ['hypertension']);
    expect(findWorstRuleEvaluation(result.perCondition[0])).toBeUndefined();
  });
});
