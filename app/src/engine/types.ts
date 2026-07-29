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
  /**
   * Micronutrients (Phase 9) — added so the symptom-nutrient correlation
   * feature (content/symptom-nutrient-mapping.json) has a real field to
   * check most of the PRD's 28-symptom library against, rather than
   * marking the majority of symptoms "not evaluated". Deliberately does
   * NOT include a "fluids"/water field even though the PRD names fluids
   * for one symptom (chronic constipation) — a food's own water content
   * isn't a meaningful proxy for the user's separate hydration habits, so
   * that one nutrient-rule stays `requiresData` rather than being
   * force-fit onto this type. See app/README.md "Symptom correlation
   * notes" for the full per-symptom nutrient-mapping rationale.
   */
  zincMg: number;
  biotinMcg: number;
  vitaminAMcg: number;
  vitaminCMg: number;
  vitaminKMcg: number;
  vitaminB12Mcg: number;
  vitaminB6Mg: number;
  folateMcg: number;
  magnesiumMg: number;
  riboflavinMg: number;
  niacinMg: number;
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

/**
 * Phase 9 — the direction a symptom's associated nutrient should be
 * checked in. Almost every PRD symptom-nutrient pair is a floor (a
 * shortfall is the concern, same as condition-rules.json's FloorRule);
 * "Swelling / edema"'s sodium entry is the one PRD-named exception
 * ("Sodium excess (common)" — too much, not too little).
 */
export type NutrientDirection = 'floor' | 'ceiling';

/** One evaluable nutrient rule within a symptom's mapping entry. */
export interface SymptomNutrientRule {
  nutrient: NutrientKey;
  direction: NutrientDirection;
  evidenceStrength: EvidenceStrength;
  /** Citation for *this specific symptom-nutrient association claim* —
   * deliberately separate from nutrient-reference-values.json's `source`,
   * which only backs the numeric RDA/DRI target shown alongside it. A
   * source for "18mg is the RDA" says nothing about whether "brittle
   * nails" is actually a documented sign of low iron intake (it isn't,
   * per NIH ODS's own Iron-Consumer fact sheet — the owner caught this
   * exact gap, 2026-07-29). Required on every rule, same rendering
   * discipline as condition-rules.json/nutrient-reference-values.json's
   * `source` fields: rendered verbatim to end users by
   * SymptomEducationModal.tsx, so it must be a real, checkable citation
   * for the association itself, never invented, and never an internal
   * cross-reference. */
  associationSource: string;
}

/**
 * A nutrient the PRD names for a symptom but that isn't evaluable today —
 * either no NutrientProfile field exists for it at all (a fully generic
 * mention like "B Vitamins"), or it isn't a meaningful per-food nutrient
 * to sum (fluids/water — see NutrientProfile's own doc comment). Mirrors
 * ConditionRule's `RequiresDataRule` — surfaced explicitly, never silently
 * dropped.
 */
export interface SymptomRequiresDataRule {
  label: string;
  reason: string;
}

/**
 * content/symptom-nutrient-mapping.json's per-symptom entry — the PRD's
 * "second, related dataset" (§4) alongside condition-rules.json, joined to
 * symptom-library.json by `symptomId`. Red-flag symptoms (per
 * symptom-library.json's own `isRedFlag`) carry no nutrient rules at all —
 * bypassing the correlation note entirely is enforced by construction,
 * not by a runtime check the LLM/UI could get wrong.
 */
export interface SymptomMapping {
  symptomId: string;
  isRedFlag: boolean;
  nutrientRules: SymptomNutrientRule[];
  requiresData: SymptomRequiresDataRule[];
}

/** One logged symptom's real, computed correlation fact for a single
 * nutrient rule — engine/symptomCorrelation.ts's per-pair output, before
 * grouping across symptoms that share a nutrient. */
export interface SymptomNutrientCorrelation {
  symptomId: string;
  symptomName: string;
  nutrient: NutrientKey;
  label: string;
  direction: NutrientDirection;
  value: number;
  limit: number;
  percentOfLimit: number;
  /** Never "conflict" — a symptom correlation is advisory, not a safety
   * threshold, same "floor rules never reach conflict" philosophy as
   * FloorRule, applied here to ceiling-direction rules too (deliberately
   * softer framing for this specific feature). */
  status: 'fits' | 'caution';
  evidenceStrength: EvidenceStrength;
  fact: string;
}

/** Same nutrient, grouped across every currently-logged symptom that
 * names it — the Tracker UI shows one row per nutrient, not one per
 * symptom. `evidenceStrength` is the weakest tier among the contributing
 * symptoms (the more conservative/more-hedged choice), per
 * engine/symptomCorrelation.ts's own reasoning. */
export interface GroupedSymptomNutrientCorrelation extends Omit<SymptomNutrientCorrelation, 'symptomId' | 'symptomName'> {
  relatedSymptomNames: string[];
}

export interface SymptomRedFlag {
  symptomId: string;
  symptomName: string;
}

export interface SymptomNotEvaluated {
  symptomId: string;
  symptomName: string;
  label: string;
  reason: string;
}

/** engine/symptomCorrelation.ts's top-level output — red flags, grouped
 * nutrient correlations, and the not-evaluated list, kept as three
 * separate arrays rather than one combined shape so the red-flag/
 * clinician-referral path can never be accidentally conflated with the
 * ordinary nutrient-note path at a call site. */
export interface SymptomCorrelationEvaluation {
  redFlags: SymptomRedFlag[];
  nutrientCorrelations: GroupedSymptomNutrientCorrelation[];
  notEvaluated: SymptomNotEvaluated[];
}
