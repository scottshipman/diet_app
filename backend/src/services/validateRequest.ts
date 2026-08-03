import type { ExplanationRequest, GroundedFact } from './bedrockExplain';
import type { MealSuggestionRequest, SuggestionCandidate } from './bedrockSuggest';

/**
 * Field-level shape/length/enum validation for the two LLM-bound routes
 * (`/explain`, `/suggest`). api.ts previously only checked top-level shape
 * (kind enum + "is this an array") before template-interpolating every
 * field straight into the Bedrock prompt (bedrockExplain.ts/bedrockSuggest.ts)
 * -- an oversized or malformed field (a caller with valid IAM creds, since
 * that's the only auth layer here) could inflate Bedrock cost or widen the
 * prompt-injection surface. These caps are generous relative to any real
 * app-generated request (a recipe/tracker period has a handful of facts,
 * a suggestion request has a handful of candidates) -- they're here to
 * reject abuse, not to constrain legitimate use.
 */

const MAX_FACTS = 50;
const MAX_LABEL_LENGTH = 200;
const MAX_DETAIL_LENGTH = 500;
const MAX_PERIOD_LABEL_LENGTH = 100;
const MAX_QUERY_LENGTH = 500;
const MAX_CANDIDATES = 20;
const MAX_NAME_LENGTH = 200;
const MAX_DESCRIPTION_LENGTH = 1000;
const MAX_EQUIPMENT_ITEMS = 20;
const MAX_ID_LENGTH = 200;

const FIT_STATUSES = new Set(['fits', 'caution', 'conflict']);
const EVIDENCE_STRENGTHS = new Set(['strong', 'moderate', 'weak']);
const EXPLANATION_KINDS = new Set(['recipe_fit', 'tracker_recap']);
const MEAL_TYPES = new Set(['breakfast', 'lunch', 'dinner', 'snack']);
const COOKING_TIME_PREFERENCES = new Set(['under_15', '15_to_30', '30_to_60', 'over_60']);
const EQUIPMENT_IDS = new Set(['stovetop', 'oven', 'slow_cooker', 'pressure_cooker', 'air_fryer', 'microwave', 'no_cook']);

function isBoundedString(value: unknown, maxLength: number): value is string {
  return typeof value === 'string' && value.length <= maxLength;
}

function isGroundedFact(value: unknown): value is GroundedFact {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const record = value as Record<string, unknown>;
  return (
    isBoundedString(record.label, MAX_LABEL_LENGTH) &&
    FIT_STATUSES.has(record.status as string) &&
    isBoundedString(record.detail, MAX_DETAIL_LENGTH) &&
    EVIDENCE_STRENGTHS.has(record.evidenceStrength as string)
  );
}

export function parseExplanationRequest(body: unknown): ExplanationRequest | null {
  if (typeof body !== 'object' || body === null) {
    return null;
  }
  const record = body as Record<string, unknown>;
  if (!EXPLANATION_KINDS.has(record.kind as string)) {
    return null;
  }
  if (record.periodLabel !== undefined && !isBoundedString(record.periodLabel, MAX_PERIOD_LABEL_LENGTH)) {
    return null;
  }
  if (!Array.isArray(record.facts) || record.facts.length > MAX_FACTS || !record.facts.every(isGroundedFact)) {
    return null;
  }
  return record as unknown as ExplanationRequest;
}

function isSuggestionCandidate(value: unknown): value is SuggestionCandidate {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const record = value as Record<string, unknown>;
  return (
    isBoundedString(record.id, MAX_ID_LENGTH) &&
    isBoundedString(record.name, MAX_NAME_LENGTH) &&
    MEAL_TYPES.has(record.mealType as string) &&
    isBoundedString(record.description, MAX_DESCRIPTION_LENGTH) &&
    Array.isArray(record.facts) &&
    record.facts.length <= MAX_FACTS &&
    record.facts.every(isGroundedFact) &&
    COOKING_TIME_PREFERENCES.has(record.timeBand as string) &&
    Array.isArray(record.equipment) &&
    record.equipment.length <= MAX_EQUIPMENT_ITEMS &&
    record.equipment.every((item) => EQUIPMENT_IDS.has(item as string))
  );
}

export function parseMealSuggestionRequest(body: unknown): MealSuggestionRequest | null {
  if (typeof body !== 'object' || body === null) {
    return null;
  }
  const record = body as Record<string, unknown>;
  if (!isBoundedString(record.query, MAX_QUERY_LENGTH)) {
    return null;
  }
  if (
    !Array.isArray(record.candidates) ||
    record.candidates.length > MAX_CANDIDATES ||
    !record.candidates.every(isSuggestionCandidate)
  ) {
    return null;
  }
  return record as unknown as MealSuggestionRequest;
}
