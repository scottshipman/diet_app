import { buildConditionFacts, buildMicronutrientFacts } from '../explanationFacts';
import type { ConditionId, MicronutrientGridItem, MultiConditionEvaluation } from '../types';

describe('buildConditionFacts', () => {
  const conditionNameById = new Map<ConditionId, string>([['hypertension', 'Hypertension']]);

  it('builds one fact per evaluable rule, prefixed with the condition name', () => {
    const evaluation: MultiConditionEvaluation = {
      hasConflict: false,
      hasCaution: true,
      perCondition: [
        {
          conditionId: 'hypertension',
          status: 'caution',
          ruleEvaluations: [
            {
              ruleId: 'sodium-ceiling',
              ruleType: 'ceiling',
              label: 'Sodium ceiling',
              evidenceStrength: 'strong',
              status: 'caution',
              fact: '68% of your 2,300mg daily sodium limit',
            },
          ],
        },
      ],
    };

    const facts = buildConditionFacts(evaluation, conditionNameById);

    expect(facts).toEqual([
      {
        label: 'Hypertension — Sodium ceiling',
        status: 'caution',
        detail: '68% of your 2,300mg daily sodium limit',
        evidenceStrength: 'strong',
      },
    ]);
  });

  it('excludes not_evaluated rules (no number to ground on)', () => {
    const evaluation: MultiConditionEvaluation = {
      hasConflict: false,
      hasCaution: false,
      perCondition: [
        {
          conditionId: 'hypertension',
          status: 'fits',
          ruleEvaluations: [
            {
              ruleId: 'carb-consistency',
              ruleType: 'requires_data',
              label: 'Carb consistency',
              evidenceStrength: 'moderate',
              status: 'not_evaluated',
              fact: 'Requires multi-meal data not yet tracked',
            },
          ],
        },
      ],
    };

    expect(buildConditionFacts(evaluation, conditionNameById)).toEqual([]);
  });

  it('falls back to the raw conditionId when no display name is registered', () => {
    const evaluation: MultiConditionEvaluation = {
      hasConflict: false,
      hasCaution: false,
      perCondition: [
        {
          conditionId: 'ckd',
          status: 'fits',
          ruleEvaluations: [
            {
              ruleId: 'potassium-ceiling',
              ruleType: 'ceiling',
              label: 'Potassium ceiling',
              evidenceStrength: 'strong',
              status: 'fits',
              fact: '30% of your 2,500mg daily potassium limit',
            },
          ],
        },
      ],
    };

    const facts = buildConditionFacts(evaluation, new Map());
    expect(facts[0].label).toBe('ckd — Potassium ceiling');
  });
});

describe('buildMicronutrientFacts', () => {
  it('synthesizes a fact sentence with the item’s own numbers', () => {
    const grid: MicronutrientGridItem[] = [
      {
        nutrient: 'ironMg',
        label: 'Iron',
        value: 12,
        limit: 18,
        percentOfLimit: 0.667,
        status: 'caution',
        source: 'NIH ODS Iron Fact Sheet',
        fromConditionRule: false,
      },
    ];

    const facts = buildMicronutrientFacts(grid);

    expect(facts).toEqual([
      {
        label: 'Iron',
        status: 'caution',
        detail: '67% of the general daily target (12 of 18)',
        evidenceStrength: 'strong',
      },
    ]);
  });

  it('rounds a floating-point-imprecise value to 1 decimal place in the detail string', () => {
    const impreciseValue = Array(7).fill(1.0347).reduce((a, b) => a + b, 0);
    expect(Number.isInteger(impreciseValue * 10)).toBe(false); // sanity: this really is float-imprecise

    const grid: MicronutrientGridItem[] = [
      {
        nutrient: 'ironMg',
        label: 'Iron',
        value: impreciseValue,
        limit: 18,
        percentOfLimit: impreciseValue / 18,
        status: 'caution',
        source: 'NIH ODS Iron Fact Sheet',
        fromConditionRule: false,
      },
    ];

    const facts = buildMicronutrientFacts(grid);

    expect(facts[0].detail).toContain('(7.2 of 18)');
  });

  it('labels condition-rule-derived items as condition-specific', () => {
    const grid: MicronutrientGridItem[] = [
      {
        nutrient: 'potassiumMg',
        label: 'Potassium',
        value: 2000,
        limit: 2500,
        percentOfLimit: 0.8,
        status: 'caution',
        source: '80% of your 2,500mg daily potassium limit',
        fromConditionRule: true,
      },
    ];

    const facts = buildMicronutrientFacts(grid);

    expect(facts[0].detail).toContain('your condition-specific target');
  });
});
