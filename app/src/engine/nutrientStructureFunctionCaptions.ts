import type { NutrientKey } from './types';

/**
 * FDA/FTC structure/function-claim-style captions (2026-07-24) — the
 * fix for a real compliance gap: `NutrientGauge`'s per-nutrient caption
 * used to read "May relate to logged {symptom}" whenever a currently-
 * logged symptom named that nutrient (engine/symptomCorrelation.ts). That
 * pattern — a live, personalized computed value paired with a named
 * symptom — is exactly what FDA/FTC guidance treats as an impermissible
 * disease/symptom-mitigation claim rather than a permitted structure/
 * function claim ("Iron helps maintain normal red blood cell production"
 * is fine; "your low iron may relate to your fatigue" is not, regardless
 * of the hedging language). See app/README.md "Nutrient caption notes"
 * for the full incident writeup.
 *
 * Every caption below describes a nutrient's normal, positive biological
 * role only — never a symptom, ailment, deficiency consequence, disease,
 * or the user's own tracked data — and is shown on every gauge row
 * unconditionally (NutrientGauge.tsx), not just rows a symptom happens to
 * flag. Standard, uncontroversial structure/function phrasing, the same
 * register as an FDA-compliant supplement label — deliberately generic
 * and free of any citation need (unlike condition-rules.json/
 * nutrient-reference-values.json's numeric thresholds, a claim like
 * "supports normal energy metabolism" isn't a specific quantitative fact
 * requiring its own source).
 *
 * Covers every nutrient content/nutrient-reference-values.json defines —
 * the exhaustive set NutrientGauge can ever be asked to render, via
 * either the Tracker's fixed 4-nutrient grid (engine/micronutrients.ts's
 * `MICRONUTRIENT_GRID`) or a symptom-correlation-triggered extra row
 * (engine/micronutrients.ts's `mergeSymptomCorrelationsIntoGrid`).
 */
export const NUTRIENT_STRUCTURE_FUNCTION_CAPTIONS: Partial<Record<NutrientKey, string>> = {
  potassiumMg: 'Potassium supports normal muscle contraction and nerve signaling.',
  ironMg: 'Iron supports normal red blood cell formation and oxygen transport.',
  vitaminDMcg: 'Vitamin D supports normal bone health and immune function.',
  calciumMg: 'Calcium supports strong bones and teeth.',
  zincMg: 'Zinc supports normal immune function.',
  biotinMcg: 'Biotin supports normal energy metabolism.',
  vitaminAMcg: 'Vitamin A supports normal vision and immune function.',
  vitaminCMg: 'Vitamin C supports normal collagen formation and immune function.',
  vitaminKMcg: 'Vitamin K supports normal blood clotting function.',
  vitaminB12Mcg: 'Vitamin B12 supports normal red blood cell formation and nervous system function.',
  vitaminB6Mg: 'Vitamin B6 supports normal protein and energy metabolism.',
  folateMcg: 'Folate supports normal red blood cell formation.',
  magnesiumMg: 'Magnesium supports normal muscle and nerve function.',
  omega3G: 'Omega-3 fatty acids support normal cardiovascular function.',
  fiberG: 'Fiber supports normal digestive function.',
  riboflavinMg: 'Riboflavin supports normal energy metabolism.',
  niacinMg: 'Niacin supports normal energy metabolism and nervous system function.',
  proteinG: 'Protein supports normal muscle maintenance and repair.',
  sodiumMg: 'Sodium supports normal fluid balance in the body.',
};
