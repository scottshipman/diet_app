/**
 * Types for the deterministic nutrient-threshold engine.
 *
 * Per the architecture doc's layering, this is the "safety-critical core":
 * it never calls an LLM and every status it returns must carry the specific
 * numeric fact behind it, so a later LLM explanation always has something
 * real to ground on (PRD §3, "LLM explains, never calculates").
 */

/** A single nutrient's value on a food/recipe item, or on an aggregated
 * daily/weekly total — the evaluator doesn't care which, it just evaluates
 * whatever profile it's handed against the same per-condition rules. */
export interface NutrientProfile {
  calories: number;
  sodiumMg: number;
  potassiumMg: number;
  phosphorusMg: number;
  saturatedFatG: number;
  transFatG: number;
  addedSugarG: number;
  fiberG: number;
  proteinG: number;
  omega3G: number;
  /**
   * Total carbohydrate/fat (Phase 5) — added alongside the existing
   * saturated/trans-fat sub-components specifically for the Tracker's
   * macro breakdown chart (design guide §1.3/§2.5), which needs
   * protein/carbs/fat as shares of total calories. No condition rule
   * references these directly (the 7 MVP conditions only govern the
   * sub-components already above), so this is purely a reporting field.
   */
  carbsG: number;
  fatG: number;
  /**
   * Micronutrients (Phase 5) — added for the Tracker's vitamins/minerals
   * grid (design guide §1.3 item 4). None of the 7 MVP conditions define a
   * ceiling/floor rule against these, so they're always evaluated against
   * the general DRI reference in content/nutrient-reference-values.json,
   * never a ConditionRule — see engine/micronutrients.ts.
   */
  ironMg: number;
  vitaminDMcg: number;
  calciumMg: number;
  containsArtificialDyes: boolean;
  containsArtificialPreservatives: boolean;
  containsAlcohol: boolean;
}

export type NutrientKey = Exclude<
  keyof NutrientProfile,
  'containsArtificialDyes' | 'containsArtificialPreservatives' | 'containsAlcohol'
>;

export type BooleanFlagKey = Extract<
  keyof NutrientProfile,
  'containsArtificialDyes' | 'containsArtificialPreservatives' | 'containsAlcohol'
>;

/** The 7 MVP conditions, per PRD §2's condition library table. */
export type ConditionId =
  | 'hypertension'
  | 'hyperlipidemia'
  | 'type2_diabetes'
  | 'obesity_weight_management'
  | 'ckd'
  | 'nafld'
  | 'adhd';

export type ConditionCategory = 'cardiometabolic' | 'weight' | 'renal' | 'hepatic' | 'mental_health';

export interface ConditionMeta {
  id: ConditionId;
  name: string;
  category: ConditionCategory;
}

/**
 * Per PRD §3's evidence-strength tiering requirement: cardiometabolic/renal
 * rules rest on high-certainty clinical guidance, ADHD's rules rest on
 * comparatively lower-certainty evidence. This tag exists so a later LLM
 * explanation can hedge language accordingly ("some evidence suggests..."
 * vs. a more definitive framing) — the tag itself is also a fact the
 * evaluator surfaces, not something the LLM decides.
 */
export type EvidenceStrength = 'strong' | 'moderate' | 'weak';

export type FitStatus = 'fits' | 'caution' | 'conflict';

interface ConditionRuleBase {
  id: string;
  conditionId: ConditionId;
  label: string;
  evidenceStrength: EvidenceStrength;
  /** Citation for the numeric value — required since these are real
   * clinical-adjacent numbers with no RD review yet (see app/README.md). */
  source: string;
  /** Caveats worth surfacing verbatim (e.g. "not personalized to body
   * weight") — kept separate from `source` so callers can render it
   * distinctly if they want to. */
  note?: string;
}

export interface CeilingRule extends ConditionRuleBase {
  type: 'ceiling';
  nutrient: NutrientKey;
  /** The daily limit this nutrient should not exceed. */
  dailyLimit: number;
  /** Fraction of dailyLimit (0-1) at/above which status becomes "caution"
   * rather than "fits". Exceeding dailyLimit itself is always "conflict". */
  cautionAbovePct: number;
}

export interface FloorRule extends ConditionRuleBase {
  type: 'floor';
  nutrient: NutrientKey;
  /** The daily target this nutrient should reach, cumulatively. */
  dailyTarget: number;
  /**
   * Fraction of dailyTarget (0-1) a single profile must provide to count
   * as a "meaningful contribution" ("fits"); anything less is "caution".
   * Floor rules deliberately never produce "conflict" — a food that isn't
   * rich in fiber/protein/omega-3 isn't unsafe the way exceeding a sodium
   * ceiling is, so "conflict" is reserved for actual ceiling breaches and
   * flag rules below. See app/README.md "Engine notes" for the reasoning.
   */
  meaningfulContributionPct: number;
}

export interface FlagRule extends ConditionRuleBase {
  type: 'flag';
  flag: BooleanFlagKey;
  onPresence: 'caution' | 'conflict';
}

/**
 * A rule the PRD names but that isn't evaluable from a single
 * NutrientProfile — either because it's a multi-meal temporal pattern
 * (carb-consistency-per-meal, meal-timing consistency) or because it needs
 * user data the app doesn't collect yet (CKD's body-weight-scaled protein
 * guidance). The evaluator surfaces these explicitly as "not_evaluated"
 * with a reason, rather than silently skipping them or guessing a default.
 */
export interface RequiresDataRule extends ConditionRuleBase {
  type: 'requires_data';
  reason: string;
}

export type ConditionRule = CeilingRule | FloorRule | FlagRule | RequiresDataRule;

export interface RuleEvaluation {
  ruleId: string;
  ruleType: ConditionRule['type'];
  label: string;
  evidenceStrength: EvidenceStrength;
  status: FitStatus | 'not_evaluated';
  /** Always populated — the specific numeric (or explicit not-evaluated)
   * fact required for later LLM grounding. Never just a bare flag. */
  fact: string;
  value?: number;
  limit?: number;
  percentOfLimit?: number;
}

export interface ConditionEvaluation {
  conditionId: ConditionId;
  /** Worst-of across this condition's evaluable rules (conflict > caution >
   * fits); "not_evaluated" rules don't affect this rollup. */
  status: FitStatus;
  ruleEvaluations: RuleEvaluation[];
}

export interface MultiConditionEvaluation {
  perCondition: ConditionEvaluation[];
  hasConflict: boolean;
  hasCaution: boolean;
}

/**
 * Calories split into protein/carbs/fat shares (Phase 5, engine/aggregate.ts)
 * for the Tracker's macro breakdown chart. Percentages are of the three
 * macros' combined calorie contribution, not of `totalCalories` directly —
 * see aggregate.ts for why. Fiber is reported alongside as an absolute
 * gram figure (its calories are already counted inside carbsG), matching
 * the design guide's own mockup, which shows fiber as "14g" rather than a
 * percentage.
 */
export interface MacroBreakdown {
  totalCalories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
  proteinPct: number;
  carbsPct: number;
  fatPct: number;
}

/**
 * One row of the Tracker's vitamins/minerals grid (Phase 5,
 * engine/micronutrients.ts) — per the design guide's "two reference
 * systems" instruction: `fromConditionRule: true` means the value/limit
 * came from an active condition's own ceiling/floor rule (the stricter,
 * safety-relevant reference); `false` means it fell back to the general
 * DRI adequacy reference because no active condition governs this
 * nutrient.
 */
export interface MicronutrientGridItem {
  nutrient: NutrientKey;
  label: string;
  value: number;
  limit: number;
  percentOfLimit: number;
  status: FitStatus;
  source: string;
  fromConditionRule: boolean;
}
