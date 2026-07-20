import type { ConditionId, MicronutrientGridItem, MultiConditionEvaluation } from './types';

/**
 * Placeholder plain-language recap for the Tracker's summary panel (design
 * guide §1.3: "a visual tie-in... and an LLM-generated plain-language
 * recap of the period"). This is deliberately NOT an LLM call — Phase 7 is
 * where a real `ExplanationProvider`/Bedrock-backed implementation lands,
 * and this phase has zero AWS dependency by design (see the implementation
 * plan's Phase 5/6 split). Every sentence here is built from facts the
 * Phase 3 evaluator already computed (never a new number), so swapping
 * this out for the real explanation provider later is a drop-in
 * replacement at the call site, same pattern as `NutrientDataProvider`/
 * `RecipeProvider`.
 */
export function buildTrackerRecap(
  evaluation: MultiConditionEvaluation,
  micronutrients: MicronutrientGridItem[],
  conditionNameById: Map<ConditionId, string>,
  periodLabel: 'today' | 'this week'
): string {
  if (evaluation.perCondition.length === 0) {
    return 'Add your conditions in Settings, and log a meal, to see a personalized recap here.';
  }

  const conflict = evaluation.perCondition.find((c) => c.status === 'conflict');
  const caution = evaluation.perCondition.find((c) => c.status === 'caution');
  const flagged = conflict ?? caution;

  let headline: string;
  if (flagged) {
    const worstRule = flagged.ruleEvaluations
      .filter((r) => r.status !== 'not_evaluated')
      .sort((a, b) => (b.percentOfLimit ?? 0) - (a.percentOfLimit ?? 0))[0];
    const conditionName = conditionNameById.get(flagged.conditionId) ?? flagged.conditionId;
    const verb = flagged.status === 'conflict' ? 'over' : 'approaching';
    headline = worstRule
      ? `You're ${verb} a ${conditionName} limit ${periodLabel}: ${worstRule.fact}.`
      : `You're in ${flagged.status} range for ${conditionName} ${periodLabel}.`;
  } else {
    headline = `You're within every active condition's thresholds ${periodLabel}.`;
  }

  const lowMicronutrient = micronutrients
    .filter((m) => m.status === 'caution' && !m.fromConditionRule)
    .sort((a, b) => a.percentOfLimit - b.percentOfLimit)[0];

  if (!lowMicronutrient) {
    return headline;
  }

  const pct = Math.round(lowMicronutrient.percentOfLimit * 100);
  return `${headline} Your ${lowMicronutrient.label.toLowerCase()} intake has averaged ${pct}% of the general daily target ${periodLabel}.`;
}
