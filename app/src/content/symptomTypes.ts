import type { EvidenceStrength } from '../engine/types';

/**
 * The design guide's checklist grouping (§1.1) plus "metabolic", which the
 * PRD's symptom table uses for swelling/edema and both red-flag symptoms
 * but the design guide's prose list of body systems doesn't separately
 * name — added here since those symptoms need a group to render under.
 */
export type SymptomBodySystem =
  | 'hair_skin_nails'
  | 'energy_muscle'
  | 'neurological'
  | 'bone_joint'
  | 'vision'
  | 'mouth_tongue'
  | 'digestive'
  | 'cardiovascular'
  | 'immune'
  | 'metabolic';

export interface SymptomMeta {
  id: string;
  name: string;
  bodySystem: SymptomBodySystem;
  /**
   * Free-form nutrient labels (e.g. "Vitamin B12", "Iron") rather than the
   * engine's NutrientKey union — the engine's NutrientProfile currently
   * only tracks the handful of nutrients the 7 MVP conditions govern
   * (sodium, potassium, phosphorus, fats, sugar, fiber, protein, omega-3).
   * Most symptom-associated nutrients here (iron, zinc, biotin, vitamins
   * A/C/D/K/B-complex, calcium, magnesium) aren't part of that type yet.
   * Extending NutrientProfile to cover these is Phase 9's job, when the
   * symptom-to-nutrient correlation engine actually needs to compute
   * against them — not Phase 2's.
   */
  associatedNutrients: string[];
  evidenceStrength: EvidenceStrength;
  /**
   * Per PRD Story 6: red-flag symptoms must trigger a direct
   * clinician-referral response instead of a nutrient-correlation note.
   * Phase 2 only carries this flag as data — the actual routing/bypass
   * logic is Phase 9's "hard-coded red-flag path".
   */
  isRedFlag: boolean;
  note?: string;
}
