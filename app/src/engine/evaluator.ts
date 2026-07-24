import { conditionRules as defaultConditionRules } from '../content';
import type {
  CeilingRule,
  ConditionEvaluation,
  ConditionId,
  ConditionRule,
  FitStatus,
  FlagRule,
  FloorRule,
  MultiConditionEvaluation,
  NutrientProfile,
  RequiresDataRule,
  RuleEvaluation,
} from './types';

const STATUS_SEVERITY: Record<FitStatus, number> = { fits: 0, caution: 1, conflict: 2 };

function worstStatus(statuses: FitStatus[]): FitStatus {
  return statuses.reduce<FitStatus>(
    (worst, s) => (STATUS_SEVERITY[s] > STATUS_SEVERITY[worst] ? s : worst),
    'fits'
  );
}

function formatPct(fraction: number): string {
  return `${Math.round(fraction * 100)}%`;
}

/**
 * A summed profile value (e.g. a day/week total) is a running float sum
 * and routinely lands on something like `56.31999999999999` — round to 1
 * decimal place for any user- or LLM-facing text. The underlying `value`
 * field on `RuleEvaluation` stays full precision; only this formatted
 * copy, used inside `fact`, is rounded.
 */
function formatValue(n: number): string {
  const rounded = Math.round(n * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

function evaluateCeiling(rule: CeilingRule, profile: NutrientProfile): RuleEvaluation {
  const value = profile[rule.nutrient];
  const percentOfLimit = value / rule.dailyLimit;
  const status: FitStatus =
    value > rule.dailyLimit ? 'conflict' : percentOfLimit >= rule.cautionAbovePct ? 'caution' : 'fits';

  const fact =
    status === 'conflict'
      ? `${rule.label}: ${formatValue(value)} exceeds the daily ${rule.dailyLimit} limit (${formatPct(percentOfLimit)} of limit)`
      : `${rule.label}: ${formatValue(value)} is ${formatPct(percentOfLimit)} of the daily ${rule.dailyLimit} limit`;

  return {
    ruleId: rule.id,
    ruleType: 'ceiling',
    label: rule.label,
    evidenceStrength: rule.evidenceStrength,
    status,
    fact,
    value,
    limit: rule.dailyLimit,
    percentOfLimit,
  };
}

function evaluateFloor(rule: FloorRule, profile: NutrientProfile): RuleEvaluation {
  const value = profile[rule.nutrient];
  const percentOfTarget = value / rule.dailyTarget;
  // Floor rules never reach "conflict" — see FloorRule's doc comment in
  // types.ts for why (a food low in fiber/protein/omega-3 isn't unsafe the
  // way exceeding a ceiling is).
  const status: FitStatus = percentOfTarget >= rule.meaningfulContributionPct ? 'fits' : 'caution';

  const fact = `${rule.label}: ${formatValue(value)} is ${formatPct(percentOfTarget)} of the daily ${rule.dailyTarget} target`;

  return {
    ruleId: rule.id,
    ruleType: 'floor',
    label: rule.label,
    evidenceStrength: rule.evidenceStrength,
    status,
    fact,
    value,
    limit: rule.dailyTarget,
    percentOfLimit: percentOfTarget,
  };
}

function evaluateFlag(rule: FlagRule, profile: NutrientProfile): RuleEvaluation {
  const present = profile[rule.flag];
  const status: FitStatus = present ? rule.onPresence : 'fits';
  const fact = present ? `${rule.label}: present` : `${rule.label}: not present`;

  return {
    ruleId: rule.id,
    ruleType: 'flag',
    label: rule.label,
    evidenceStrength: rule.evidenceStrength,
    status,
    fact,
  };
}

function evaluateRequiresData(rule: RequiresDataRule): RuleEvaluation {
  return {
    ruleId: rule.id,
    ruleType: 'requires_data',
    label: rule.label,
    evidenceStrength: rule.evidenceStrength,
    status: 'not_evaluated',
    fact: `${rule.label}: not evaluated — ${rule.reason}`,
  };
}

function evaluateRule(rule: ConditionRule, profile: NutrientProfile): RuleEvaluation {
  switch (rule.type) {
    case 'ceiling':
      return evaluateCeiling(rule, profile);
    case 'floor':
      return evaluateFloor(rule, profile);
    case 'flag':
      return evaluateFlag(rule, profile);
    case 'requires_data':
      return evaluateRequiresData(rule);
  }
}

/**
 * Evaluates a single NutrientProfile (a food/recipe's profile, or an
 * aggregated daily/weekly total — the caller decides which) against every
 * active condition's rules, per condition, independently. Deliberately
 * does not collapse multiple conditions into one answer — per PRD Story 2,
 * a food that fits one active condition and conflicts with another must
 * surface both facts explicitly.
 */
export function evaluateNutrientProfile(
  profile: NutrientProfile,
  activeConditionIds: ConditionId[],
  rules: ConditionRule[] = defaultConditionRules
): MultiConditionEvaluation {
  const perCondition: ConditionEvaluation[] = activeConditionIds.map((conditionId) => {
    const ruleEvaluations = rules
      .filter((rule) => rule.conditionId === conditionId)
      .map((rule) => evaluateRule(rule, profile));

    const evaluableStatuses = ruleEvaluations
      .filter((r): r is RuleEvaluation & { status: FitStatus } => r.status !== 'not_evaluated')
      .map((r) => r.status);

    return {
      conditionId,
      status: worstStatus(evaluableStatuses),
      ruleEvaluations,
    };
  });

  return {
    perCondition,
    hasConflict: perCondition.some((c) => c.status === 'conflict'),
    hasCaution: perCondition.some((c) => c.status === 'caution'),
  };
}
