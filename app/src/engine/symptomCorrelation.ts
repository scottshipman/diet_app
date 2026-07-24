import { nutrientReferenceValues as defaultReferenceValues, symptomNutrientMapping as defaultMapping } from '../content';
import type { NutrientReferenceValue } from '../content';
import { NUTRIENT_LABELS } from './nutrientLabels';
import type {
  EvidenceStrength,
  GroupedSymptomNutrientCorrelation,
  NutrientKey,
  NutrientProfile,
  SymptomCorrelationEvaluation,
  SymptomMapping,
  SymptomNutrientCorrelation,
} from './types';

const EVIDENCE_WEAKNESS: Record<EvidenceStrength, number> = { strong: 0, moderate: 1, weak: 2 };

function formatPct(fraction: number): string {
  return `${Math.round(fraction * 100)}%`;
}

/** Same rounding as evaluator.ts's own `formatValue` — a summed profile
 * value is a running float sum and routinely lands on something like
 * `56.31999999999999`; round to 1 decimal for the fact string only. */
function formatValue(n: number): string {
  const rounded = Math.round(n * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

/**
 * The PRD's own worked example is a floor: "your iron intake has averaged
 * 40% of the typical adequate range this week." The one ceiling-direction
 * rule (Swelling/edema's sodium entry) gets the mirror-image phrasing.
 * Never "conflict" for either direction — see
 * `SymptomNutrientCorrelation`'s own doc comment for why.
 */
function evaluateNutrientRule(
  symptomId: string,
  symptomName: string,
  rule: SymptomMapping['nutrientRules'][number],
  profile: NutrientProfile,
  referenceValues: Partial<Record<NutrientKey, NutrientReferenceValue>>,
): SymptomNutrientCorrelation | null {
  const reference = referenceValues[rule.nutrient];
  if (!reference) {
    return null;
  }

  const value = profile[rule.nutrient];
  const percentOfLimit = value / reference.dailyTarget;
  const atOrAboveThreshold = percentOfLimit >= reference.adequacyThresholdPct;
  const status: 'fits' | 'caution' =
    rule.direction === 'floor' ? (atOrAboveThreshold ? 'fits' : 'caution') : atOrAboveThreshold ? 'caution' : 'fits';

  const label = NUTRIENT_LABELS[rule.nutrient];
  const fact =
    rule.direction === 'floor'
      ? `${label} intake has averaged ${formatPct(percentOfLimit)} of the typical adequate range (${formatValue(value)} of ${reference.dailyTarget})`
      : `${label} intake has averaged ${formatPct(percentOfLimit)} of the general ${reference.dailyTarget} limit (${formatValue(value)} of ${reference.dailyTarget})`;

  return {
    symptomId,
    symptomName,
    nutrient: rule.nutrient,
    label,
    direction: rule.direction,
    value,
    limit: reference.dailyTarget,
    percentOfLimit,
    status,
    evidenceStrength: rule.evidenceStrength,
    fact,
  };
}

/**
 * Groups per-symptom correlations by nutrient — several logged symptoms
 * commonly name the same nutrient (iron appears in 8 of the 27 non-red-flag
 * rows), and the Tracker's micronutrient grid shows one row per nutrient,
 * not one per symptom. Takes the weakest evidence tier among the
 * contributing symptoms (the more conservative, more-hedged choice) rather
 * than the strongest, so the narration never overclaims relative to the
 * least-certain symptom that named this nutrient.
 */
function groupByNutrient(correlations: SymptomNutrientCorrelation[]): GroupedSymptomNutrientCorrelation[] {
  const byNutrient = new Map<NutrientKey, SymptomNutrientCorrelation[]>();
  for (const correlation of correlations) {
    const existing = byNutrient.get(correlation.nutrient) ?? [];
    existing.push(correlation);
    byNutrient.set(correlation.nutrient, existing);
  }

  return Array.from(byNutrient.values()).map((group) => {
    const weakest = group.reduce((worst, current) =>
      EVIDENCE_WEAKNESS[current.evidenceStrength] > EVIDENCE_WEAKNESS[worst.evidenceStrength] ? current : worst,
    );
    const [first] = group;
    return {
      nutrient: first.nutrient,
      label: first.label,
      direction: first.direction,
      value: first.value,
      limit: first.limit,
      percentOfLimit: first.percentOfLimit,
      status: first.status,
      fact: first.fact,
      evidenceStrength: weakest.evidenceStrength,
      relatedSymptomNames: group.map((c) => c.symptomName),
    };
  });
}

/**
 * Phase 9's core deterministic check: for every currently-logged symptom
 * (Phase 2's `user_symptoms`, a current snapshot, not a time-series —
 * see data/userSymptoms.ts), looks up its content/symptom-nutrient-mapping.json
 * entry and checks each evaluable nutrient rule against the general-
 * population reference in content/nutrient-reference-values.json (never a
 * condition rule — this check applies regardless of active conditions).
 * Red-flag symptoms are routed to `redFlags` with no nutrient evaluation
 * at all, enforced by construction (their mapping entries carry empty
 * `nutrientRules`) rather than a runtime branch that could be gotten
 * wrong — per PRD Story 6's "bypasses the nutrient-correlation note
 * entirely."
 */
export function evaluateSymptomCorrelations(
  profile: NutrientProfile,
  loggedSymptomIds: string[],
  symptomNameById: Map<string, string>,
  mappings: SymptomMapping[] = defaultMapping,
  referenceValues: Partial<Record<NutrientKey, NutrientReferenceValue>> = defaultReferenceValues,
): SymptomCorrelationEvaluation {
  const mappingById = new Map(mappings.map((m) => [m.symptomId, m]));

  const redFlags: SymptomCorrelationEvaluation['redFlags'] = [];
  const rawCorrelations: SymptomNutrientCorrelation[] = [];
  const notEvaluated: SymptomCorrelationEvaluation['notEvaluated'] = [];

  for (const symptomId of loggedSymptomIds) {
    const mapping = mappingById.get(symptomId);
    if (!mapping) {
      continue;
    }
    const symptomName = symptomNameById.get(symptomId) ?? symptomId;

    if (mapping.isRedFlag) {
      redFlags.push({ symptomId, symptomName });
      continue;
    }

    for (const rule of mapping.nutrientRules) {
      const correlation = evaluateNutrientRule(symptomId, symptomName, rule, profile, referenceValues);
      if (correlation) {
        rawCorrelations.push(correlation);
      }
    }

    for (const requiresData of mapping.requiresData) {
      notEvaluated.push({ symptomId, symptomName, label: requiresData.label, reason: requiresData.reason });
    }
  }

  return {
    redFlags,
    nutrientCorrelations: groupByNutrient(rawCorrelations),
    notEvaluated,
  };
}

function decapitalize(text: string): string {
  return text.charAt(0).toLowerCase() + text.slice(1);
}

/**
 * Deterministic replacement for the real-LLM narration this phase
 * originally shipped with. Live Guardrail testing (2026-07-21) found the
 * block was structural, not a wording problem: any output mentioning a
 * symptom and its correlated nutrient together got blocked by the
 * SymptomToConditionOrNutrientCausalClaim topic on topical proximity
 * alone (~80% of realistic outputs), regardless of definition/example
 * rewording or even removing the examples entirely — completely
 * independent of whether the sentence made a causal claim. Given the
 * grid's highlighted rows already carry every safety-relevant fact
 * regardless of whether narration succeeds, the LLM call was paying for
 * (and mostly failing to produce) phrasing polish, not new information —
 * not a good value trade for a Guardrail-billed call at an ~80% failure
 * rate. This template guarantees the same correlation-only,
 * clinician-referral-including wording every time, at zero AWS cost, with
 * no possibility of the classifier intervening on it (there's nothing to
 * intervene on — it never leaves the device).
 */
export function buildSymptomCorrelationNote(correlations: GroupedSymptomNutrientCorrelation[]): string | null {
  const noteworthy = correlations.filter((c) => c.status === 'caution');
  if (noteworthy.length === 0) {
    return null;
  }

  const sentences = noteworthy.map((c) => {
    const symptoms = c.relatedSymptomNames.join(', ');
    return c.evidenceStrength === 'weak'
      ? `Some evidence suggests ${decapitalize(c.fact)}, which may relate to your logged ${symptoms}.`
      : `${c.fact}, which may relate to your logged ${symptoms}.`;
  });

  return `${sentences.join(' ')} Persistent or severe symptoms are worth discussing with a healthcare provider.`;
}
