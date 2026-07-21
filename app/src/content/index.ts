import rawConditionRules from './condition-rules.json';
import rawSymptomLibrary from './symptom-library.json';
import rawNutrientReferenceValues from './nutrient-reference-values.json';
import rawSymptomNutrientMapping from './symptom-nutrient-mapping.json';
import type { ConditionMeta, ConditionRule, NutrientDirection, NutrientKey, SymptomMapping } from '../engine/types';
import type { SymptomMeta } from './symptomTypes';

/**
 * Bundled versioned JSON content — see condition-rules.json's own
 * "_disclaimer" field and app/README.md "Engine notes" for sourcing and
 * the RD-review caveat. Typed here so every other module gets compile-time
 * checking against the engine's rule union instead of importing raw JSON.
 */
export const conditionRulesContentVersion: number = rawConditionRules.contentVersion;

export const conditions: ConditionMeta[] = rawConditionRules.conditions as ConditionMeta[];

export const conditionRules: ConditionRule[] = rawConditionRules.rules as ConditionRule[];

/**
 * Bundled symptom library (Phase 2) — see symptom-library.json's own
 * "_disclaimer" field.
 */
export const symptomLibraryContentVersion: number = rawSymptomLibrary.contentVersion;

export const symptomLibrary: SymptomMeta[] = rawSymptomLibrary.symptoms as SymptomMeta[];

export type { SymptomBodySystem, SymptomMeta } from './symptomTypes';

export {
  DIETARY_PATTERN_OPTIONS,
  ALLERGY_OPTIONS,
  COOKING_TIME_OPTIONS,
  EQUIPMENT_OPTIONS,
} from './foodPreferenceOptions';
export type {
  SelectOption,
  DietaryPattern,
  AllergenId,
  CookingTimePreference,
  EquipmentId,
} from './foodPreferenceOptions';

/**
 * Bundled general-adequacy DRI reference (Phase 5) — see
 * nutrient-reference-values.json's own "_disclaimer" field. Only covers the
 * nutrients the Tracker's vitamins/minerals grid shows
 * (src/engine/micronutrients.ts); typed as a partial map over `NutrientKey`
 * rather than a full one, since most nutrients (sodium, saturated fat,
 * etc.) are only ever evaluated via condition-rules.json, never this
 * fallback.
 */
export interface NutrientReferenceValue {
  dailyTarget: number;
  adequacyThresholdPct: number;
  /** Defaults to "floor" when omitted — see this file's own JSON
   * "_disclaimer" for why only one entry (sodium) is "ceiling". */
  direction?: NutrientDirection;
  source: string;
}

export const nutrientReferenceValuesContentVersion: number = rawNutrientReferenceValues.contentVersion;

export const nutrientReferenceValues: Partial<Record<NutrientKey, NutrientReferenceValue>> =
  rawNutrientReferenceValues.references as Partial<Record<NutrientKey, NutrientReferenceValue>>;

/**
 * Bundled symptom-nutrient mapping (Phase 9) — see
 * symptom-nutrient-mapping.json's own "_disclaimer" field.
 */
export const symptomNutrientMappingContentVersion: number = rawSymptomNutrientMapping.contentVersion;

export const symptomNutrientMapping: SymptomMapping[] = rawSymptomNutrientMapping.mappings as SymptomMapping[];
