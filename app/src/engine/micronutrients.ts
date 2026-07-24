import { conditionRules as defaultConditionRules, nutrientReferenceValues } from '../content';
import { evaluateNutrientProfile } from './evaluator';
import type {
  ConditionId,
  ConditionRule,
  FitStatus,
  GroupedSymptomNutrientCorrelation,
  MicronutrientGridItem,
  NutrientKey,
  NutrientProfile,
  RuleEvaluation,
} from './types';

const STATUS_SEVERITY: Record<FitStatus, number> = { fits: 0, caution: 1, conflict: 2 };

/**
 * The Tracker's vitamins/minerals grid (design guide §1.3 item 4). Fixed to
 * these four nutrients — the ones the design guide's own mockup shows
 * (Iron, Vitamin D, Potassium, Calcium) — rather than an open-ended "core
 * micronutrients" set, since `NutrientProfile` doesn't carry a broader
 * vitamin/mineral panel and inventing one wasn't asked for.
 */
export const MICRONUTRIENT_GRID: Array<{ nutrient: NutrientKey; label: string }> = [
  { nutrient: 'ironMg', label: 'Iron' },
  { nutrient: 'vitaminDMcg', label: 'Vitamin D' },
  { nutrient: 'potassiumMg', label: 'Potassium' },
  { nutrient: 'calciumMg', label: 'Calcium' },
];

function findConditionRuleEvaluation(
  nutrient: NutrientKey,
  activeConditionIds: ConditionId[],
  ruleEvaluationsById: Map<string, RuleEvaluation>,
  rules: ConditionRule[]
): RuleEvaluation | null {
  const matches = rules
    .filter(
      (rule): rule is ConditionRule & { nutrient: NutrientKey } =>
        (rule.type === 'ceiling' || rule.type === 'floor') &&
        rule.nutrient === nutrient &&
        activeConditionIds.includes(rule.conditionId)
    )
    .map((rule) => ruleEvaluationsById.get(rule.id))
    .filter((evaluation): evaluation is RuleEvaluation => evaluation !== undefined && evaluation.status !== 'not_evaluated');

  if (matches.length === 0) {
    return null;
  }

  // If more than one active condition governs the same nutrient (not the
  // case for any of the 7 MVP conditions today, but not assumed away
  // either), surface the worst status — the same "most protective wins"
  // logic the evaluator itself uses for ConditionEvaluation.status.
  return matches.reduce((worst, current) => (STATUS_SEVERITY[current.status as FitStatus] > STATUS_SEVERITY[worst.status as FitStatus] ? current : worst));
}

/**
 * Builds the Tracker's vitamins/minerals grid for a given (already
 * aggregated day/week) profile. Per the design guide's "two reference
 * systems" instruction: a nutrient with an active condition's own
 * ceiling/floor rule uses that rule's real evaluator output directly
 * (`fromConditionRule: true`) — no separate math, so this can never drift
 * from the same fact shown elsewhere on the fit/caution/conflict rollup.
 * Everything else falls back to the general DRI adequacy reference in
 * content/nutrient-reference-values.json (`fromConditionRule: false`).
 */
export function buildMicronutrientGrid(
  profile: NutrientProfile,
  activeConditionIds: ConditionId[],
  rules: ConditionRule[] = defaultConditionRules
): MicronutrientGridItem[] {
  const evaluation = evaluateNutrientProfile(profile, activeConditionIds, rules);
  const ruleEvaluationsById = new Map<string, RuleEvaluation>(
    evaluation.perCondition.flatMap((c) => c.ruleEvaluations.map((r) => [r.ruleId, r] as const))
  );

  return MICRONUTRIENT_GRID.map(({ nutrient, label }) => {
    const conditionMatch = findConditionRuleEvaluation(nutrient, activeConditionIds, ruleEvaluationsById, rules);

    if (
      conditionMatch &&
      conditionMatch.value !== undefined &&
      conditionMatch.limit !== undefined &&
      conditionMatch.percentOfLimit !== undefined &&
      conditionMatch.status !== 'not_evaluated'
    ) {
      return {
        nutrient,
        label,
        value: conditionMatch.value,
        limit: conditionMatch.limit,
        percentOfLimit: conditionMatch.percentOfLimit,
        status: conditionMatch.status,
        source: conditionMatch.fact,
        fromConditionRule: true,
      };
    }

    const reference = nutrientReferenceValues[nutrient];
    const value = profile[nutrient];

    if (!reference) {
      // Should never happen for the 4 fixed grid nutrients above, but
      // fail loudly rather than silently guessing a limit.
      throw new Error(`No DRI reference value configured for ${nutrient}`);
    }

    const percentOfLimit = value / reference.dailyTarget;
    // Same "floor rules never reach conflict" philosophy as the evaluator
    // itself (see evaluator.ts) — a shortfall against a general adequacy
    // reference is a "caution" at most, never treated as a safety conflict.
    const status: FitStatus = percentOfLimit >= reference.adequacyThresholdPct ? 'fits' : 'caution';

    return {
      nutrient,
      label,
      value,
      limit: reference.dailyTarget,
      percentOfLimit,
      status,
      source: reference.source,
      fromConditionRule: false,
    };
  });
}

/**
 * Phase 9 — folds `symptomCorrelation.ts`'s output into the Tracker's
 * grid, per the design guide's own instruction: "if a logged symptom's
 * associated nutrient is trending low, that shows up as a highlighted row
 * in this same micronutrient list rather than as a separate screen."
 * Only adds a *new* row when the correlated nutrient isn't already one of
 * the fixed 4 grid rows (Iron/Vitamin D/Potassium/Calcium) — if it is,
 * that row's value/limit/status stay exactly what `buildMicronutrientGrid`
 * already computed (which may be a stricter condition-rule reference),
 * never overwritten by the symptom correlation's own (always
 * general-reference) computation, so the two can't disagree on the same
 * row. New rows use `fromConditionRule: false` (a symptom correlation is
 * never condition-rule-sourced, by construction — see
 * content/symptom-nutrient-mapping.json). Only "caution" correlations are
 * merged in — a "fits" correlation has nothing to highlight.
 *
 * Deliberately does NOT attach the correlated symptom's name to the
 * resulting row (removed 2026-07-24, see NutrientGauge.tsx and
 * app/README.md "Nutrient caption notes") — this function decides *which*
 * nutrients are worth surfacing, nothing more; every row (however it got
 * here) renders with the same non-personalized structure/function caption
 * as any other.
 */
export function mergeSymptomCorrelationsIntoGrid(
  grid: MicronutrientGridItem[],
  correlations: GroupedSymptomNutrientCorrelation[],
): MicronutrientGridItem[] {
  const noteworthy = correlations.filter((c) => c.status === 'caution');
  const existingNutrients = new Set(grid.map((item) => item.nutrient));

  const extraRows: MicronutrientGridItem[] = noteworthy
    .filter((c) => !existingNutrients.has(c.nutrient))
    .map((correlation) => ({
      nutrient: correlation.nutrient,
      label: correlation.label,
      value: correlation.value,
      limit: correlation.limit,
      percentOfLimit: correlation.percentOfLimit,
      status: correlation.status,
      source: correlation.fact,
      fromConditionRule: false,
    }));

  return [...grid, ...extraRows];
}
