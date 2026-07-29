import { nutrientReferenceValues, symptomLibrary, symptomNutrientMapping } from '../content';
import { NUTRIENT_LABELS } from './nutrientLabels';
import { unitForNutrient } from './nutrientUnits';
import type { EvidenceStrength, NutrientKey } from './types';

export interface SymptomEducationThreshold {
  nutrient: NutrientKey;
  label: string;
  /** Mirrors NutrientReferenceValue's own `direction` (defaults to
   * "floor" when omitted, per nutrient-reference-values.json's own
   * disclaimer) — ceiling -> "limit", floor -> "target", same wording
   * convention conditionEducation.ts uses. */
  kind: 'limit' | 'target';
  value: number;
  unit: string;
  /** Verbatim from nutrient-reference-values.json's `source` field — the
   * real NIH ODS/FDA/AHA/Dietary Guidelines citation for the numeric
   * target itself, never synthesized (same "actual sources" requirement
   * as conditionEducation.ts). Backs the *number*, not the symptom link —
   * see `associationSource` below for that. */
  source: string;
  /** Verbatim from symptom-nutrient-mapping.json's own
   * `associationSource` field — a separate citation backing the claim
   * that this symptom is actually associated with this nutrient, not
   * just that the target number is real. See `SymptomNutrientRule`'s own
   * doc comment in engine/types.ts for why these two citations must stay
   * distinct. */
  associationSource: string;
  evidenceStrength: EvidenceStrength;
}

export interface SymptomEducationContent {
  symptomId: string;
  symptomName: string;
  thresholds: SymptomEducationThreshold[];
}

/**
 * FDA SaMD educational-transparency, extended to Symptoms (PRD Story 6):
 * when a symptom is selected, the app must show which nutrient(s) it's
 * correlated with, the general reference value each is checked against,
 * and the real source — while never asserting the symptom is *caused by*
 * or *will be resolved by* diet (Story 6's own explicit constraint).
 *
 * Unlike conditionEducation.ts, a logged symptom never changes a dashboard
 * number itself — engine/symptomCorrelation.ts always checks against the
 * general-population content/nutrient-reference-values.json, regardless
 * of active conditions (see that file's own disclaimer). Logging a
 * symptom only changes *whether* a nutrient gets highlighted as
 * symptom-related in the Tracker if intake trends low — so this content,
 * and the modal that renders it, are worded as a correlation the app will
 * watch for, not a target the app is setting. See
 * domains/onboarding/components/SymptomEducationModal.tsx.
 *
 * Two separate citations per nutrient, from two separate content files
 * (2026-07-29 addition, owner-caught gap): the numeric target's `source`
 * comes from nutrient-reference-values.json (e.g. "18mg is the NIH ODS
 * RDA for iron"), while `associationSource` — whether this symptom is
 * actually a documented sign of that nutrient's deficiency — comes from
 * symptom-nutrient-mapping.json's own per-rule field. A source for the
 * number says nothing about the symptom link; conflating them let a
 * citation-less association claim hide behind a real-looking citation
 * for an unrelated number. See app/README.md "Symptom association
 * sourcing notes."
 *
 * Red-flag symptoms (`isRedFlag: true`) carry no nutrientRules by
 * construction — per PRD Story 6, they bypass nutrient correlation
 * entirely in favor of a direct clinician-referral prompt, so there's
 * nothing to disclose here and this returns null for them.
 */
export function getSymptomEducationContent(symptomId: string): SymptomEducationContent | null {
  const symptom = symptomLibrary.find((s) => s.id === symptomId);
  const mapping = symptomNutrientMapping.find((m) => m.symptomId === symptomId);
  if (!symptom || !mapping || mapping.isRedFlag) {
    return null;
  }

  const thresholds: SymptomEducationThreshold[] = mapping.nutrientRules
    .map((rule): SymptomEducationThreshold | null => {
      const reference = nutrientReferenceValues[rule.nutrient];
      if (!reference) {
        return null;
      }
      return {
        nutrient: rule.nutrient,
        label: NUTRIENT_LABELS[rule.nutrient],
        kind: (reference.direction ?? 'floor') === 'ceiling' ? 'limit' : 'target',
        value: reference.dailyTarget,
        unit: unitForNutrient(rule.nutrient),
        source: reference.source,
        associationSource: rule.associationSource,
        evidenceStrength: rule.evidenceStrength,
      };
    })
    .filter((threshold): threshold is SymptomEducationThreshold => threshold !== null);

  if (thresholds.length === 0) {
    return null;
  }

  return { symptomId, symptomName: symptom.name, thresholds };
}
