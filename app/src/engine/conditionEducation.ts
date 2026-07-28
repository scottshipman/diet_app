import { conditionRules, conditions } from '../content';
import { unitForNutrient } from './nutrientUnits';
import type { CeilingRule, ConditionId, FloorRule } from './types';

function isNumericThresholdRule(
  rule: (typeof conditionRules)[number]
): rule is CeilingRule | FloorRule {
  return rule.type === 'ceiling' || rule.type === 'floor';
}

export interface ConditionEducationThreshold {
  ruleId: string;
  label: string;
  /** ceiling -> "limit", floor -> "target" — matches the wording already
   * used elsewhere for these two rule types (see evaluator.ts's `fact`
   * strings: "...of the daily X limit" / "...of the daily X target"). */
  kind: 'limit' | 'target';
  value: number;
  unit: string;
  /** Verbatim from condition-rules.json's `source` field — the real,
   * already-cited government/clinical-body source, never synthesized
   * here (FDA SaMD educational-transparency requires citing the actual
   * source behind the actual number the evaluator uses, not a
   * rephrased or illustrative one). */
  source: string;
  /** Verbatim `note`, when the rule has one — genuinely safety-relevant
   * caveats (e.g. "not personalized," "representative default") that
   * belong in this same disclosure, not just internal engineering docs. */
  note?: string;
}

export interface ConditionEducationContent {
  conditionId: ConditionId;
  conditionName: string;
  thresholds: ConditionEducationThreshold[];
}

/**
 * FDA SaMD educational-transparency: when a condition is selected, the app
 * must show exactly which dashboard number(s) change and cite the real
 * government/clinical source behind each — see
 * domains/onboarding/components/ConditionEducationModal.tsx, which renders
 * this content, and ConditionPicker.tsx, which triggers it on selection
 * (never on deselection). Deliberately sourced live from
 * content/condition-rules.json — the exact same data the evaluator
 * actually evaluates against — rather than separately authored copy, so
 * this disclosure can never drift from real app behavior.
 *
 * Only `ceiling`/`floor` rules are included: these are the rules that set
 * an actual numeric "Target Daily X" dashboard value. `flag` rules (e.g.
 * NAFLD's alcohol flag) change fit/caution/conflict output but not a
 * numeric target, and `requires_data` rules aren't evaluated at all yet —
 * neither has a number to disclose here.
 */
export function getConditionEducationContent(conditionId: ConditionId): ConditionEducationContent | null {
  const condition = conditions.find((c) => c.id === conditionId);
  if (!condition) {
    return null;
  }

  const thresholds: ConditionEducationThreshold[] = conditionRules
    .filter((rule) => rule.conditionId === conditionId)
    .filter(isNumericThresholdRule)
    .map((rule) => {
      const value = rule.type === 'ceiling' ? rule.dailyLimit : rule.dailyTarget;
      return {
        ruleId: rule.id,
        label: rule.label,
        kind: rule.type === 'ceiling' ? 'limit' : 'target',
        value,
        unit: unitForNutrient(rule.nutrient),
        source: rule.source,
        note: rule.note,
      };
    });

  return { conditionId, conditionName: condition.name, thresholds };
}

export interface RuleSource {
  source: string;
  note?: string;
}

const RULE_SOURCE_BY_ID = new Map<string, RuleSource>(
  conditionRules.map((rule) => [rule.id, { source: rule.source, note: rule.note }])
);

/**
 * The same `source`/`note` citation `getConditionEducationContent` above
 * discloses at condition-selection time, but keyed by rule ID and covering
 * every rule type (including `flag` rules like NAFLD's alcohol check,
 * which `getConditionEducationContent` deliberately excludes since they
 * have no numeric dashboard target to disclose there). Used where a
 * specific `RuleEvaluation.ruleId` is already on screen and needs its
 * citation re-surfaced next to it — e.g. Recipe Detail's condition-fit
 * facts (owner ask, 2026-07-28: "list again the source of the thresholds
 * in a small font").
 */
export function getRuleSource(ruleId: string): RuleSource | undefined {
  return RULE_SOURCE_BY_ID.get(ruleId);
}
