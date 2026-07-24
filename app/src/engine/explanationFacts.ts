import type { GroundedFact } from '../providers/ExplanationProvider';
import type { ConditionId, MicronutrientGridItem, MultiConditionEvaluation } from './types';

/**
 * Flattens a MultiConditionEvaluation into the GroundedFact list an
 * ExplanationProvider narrates from — one fact per evaluable rule (never
 * `not_evaluated` ones, since those have no number to ground on anyway).
 * Used by both Recipe Detail and the Tracker.
 */
export function buildConditionFacts(
  evaluation: MultiConditionEvaluation,
  conditionNameById: Map<ConditionId, string>,
): GroundedFact[] {
  return evaluation.perCondition.flatMap((condition) => {
    const conditionName = conditionNameById.get(condition.conditionId) ?? condition.conditionId;
    return condition.ruleEvaluations
      .filter((rule) => rule.status !== 'not_evaluated')
      .map((rule) => ({
        label: `${conditionName} — ${rule.label}`,
        status: rule.status as GroundedFact['status'],
        detail: rule.fact,
        evidenceStrength: rule.evidenceStrength,
      }));
  });
}

/**
 * Micronutrient grid items don't carry a ready-made narrative sentence for
 * the DRI-fallback case (`fromConditionRule: false` items only have a
 * citation string in `source`, per content/nutrient-reference-values.json)
 * — so the fact sentence is synthesized here from the item's own
 * value/limit/percentOfLimit instead, guaranteeing every number the LLM
 * could cite is present in this exact string.
 *
 * `evidenceStrength` defaults to "strong": none of today's condition rules
 * targeting the 4 fixed micronutrient-grid nutrients (iron/vitamin D/
 * potassium/calcium) are tagged "weak" (ADHD's rules — the only "weak" tier
 * — target protein/omega-3, neither of which is in this grid). Revisit if
 * a future weak-evidence rule ever targets one of these four.
 */
/** A summed profile value is a running float sum and routinely lands on
 * something like `56.31999999999999` — round to 1 decimal for the fact
 * string the LLM is grounded against (and could cite verbatim). */
function formatValue(n: number): string {
  const rounded = Math.round(n * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

export function buildMicronutrientFacts(grid: MicronutrientGridItem[]): GroundedFact[] {
  return grid.map((item) => {
    const pct = Math.round(item.percentOfLimit * 100);
    const referenceKind = item.fromConditionRule ? 'your condition-specific target' : 'the general daily target';
    return {
      label: item.label,
      status: item.status,
      detail: `${pct}% of ${referenceKind} (${formatValue(item.value)} of ${formatValue(item.limit)})`,
      evidenceStrength: 'strong',
    };
  });
}
