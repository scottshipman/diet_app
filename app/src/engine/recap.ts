import { findWorstRuleEvaluation } from './evaluator';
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
  /** Grammatically fits "...thresholds {periodLabel}." — e.g. "today",
   * "this week", "yesterday", or "on Sunday" for a backdated day-strip
   * selection (see TrackerScreen.tsx's `dayPeriodLabel`). Widened from a
   * `'today' | 'this week'` literal union (2026-07-28) once the Tracker's
   * Day view started following the selected day-strip chip instead of
   * always literal today. */
  periodLabel: string
): string {
  if (evaluation.perCondition.length === 0) {
    return 'Add your conditions in Settings, and log a meal, to see a personalized recap here.';
  }

  const conflict = evaluation.perCondition.find((c) => c.status === 'conflict');
  const caution = evaluation.perCondition.find((c) => c.status === 'caution');
  const flagged = conflict ?? caution;

  let headline: string;
  if (flagged) {
    const worstRule = findWorstRuleEvaluation(flagged);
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

export interface NutritionConcern {
  label: string;
}

/**
 * A single notable "not meeting nutrition goals" concern, for Tracker's
 * "Revise your plan" link (Phase 12 follow-up) — reuses the exact same
 * worst-condition-rule-first, else-lowest-micronutrient precedence as
 * `buildTrackerRecap` above, over the same deterministic facts (never
 * derived from the LLM narration), so the recap text and the link's
 * trigger/query never disagree about what's actually flagged. `label` is
 * a short fact label (e.g. "Sodium", "Iron") suitable as a search query,
 * not a full sentence. Returns `null` when nothing is flagged, in which
 * case the link shouldn't render at all.
 */
export function findNotableNutritionConcern(
  evaluation: MultiConditionEvaluation,
  micronutrients: MicronutrientGridItem[]
): NutritionConcern | null {
  const conflict = evaluation.perCondition.find((c) => c.status === 'conflict');
  const caution = evaluation.perCondition.find((c) => c.status === 'caution');
  const flagged = conflict ?? caution;

  const worstRule = flagged ? findWorstRuleEvaluation(flagged) : undefined;

  if (worstRule) {
    return { label: worstRule.label };
  }

  const lowMicronutrient = micronutrients
    .filter((m) => m.status === 'caution' && !m.fromConditionRule)
    .sort((a, b) => a.percentOfLimit - b.percentOfLimit)[0];

  if (lowMicronutrient) {
    return { label: lowMicronutrient.label };
  }

  return null;
}
