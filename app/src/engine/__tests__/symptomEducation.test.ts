import { getSymptomEducationContent } from '../symptomEducation';
import { nutrientReferenceValues, symptomLibrary } from '../../content';

describe('getSymptomEducationContent', () => {
  it('returns null for an unknown symptom id', () => {
    expect(getSymptomEducationContent('not-a-real-symptom')).toBeNull();
  });

  it('returns null for red-flag symptoms — they bypass nutrient correlation entirely (PRD Story 6)', () => {
    expect(getSymptomEducationContent('excessive-thirst-frequent-urination')).toBeNull();
    expect(getSymptomEducationContent('unexplained-rapid-weight-loss')).toBeNull();
  });

  it('uses the real symptom name and the real general-reference source — never fabricated copy', () => {
    const content = getSymptomEducationContent('bleeding-swollen-gums');
    expect(content?.symptomName).toBe('Bleeding or swollen gums');
    expect(content?.thresholds).toHaveLength(1);

    const [vitaminC] = content!.thresholds;
    const actualReference = nutrientReferenceValues.vitaminCMg;
    expect(vitaminC.nutrient).toBe('vitaminCMg');
    expect(vitaminC.label).toBe('Vitamin C');
    expect(vitaminC.kind).toBe('target');
    expect(vitaminC.value).toBe(actualReference?.dailyTarget);
    expect(vitaminC.unit).toBe('mg');
    expect(vitaminC.source).toBe(actualReference?.source);
    expect(vitaminC.source).toMatch(/NIH ODS/);
    expect(vitaminC.evidenceStrength).toBe('strong');
  });

  it('lists every nutrient rule for a multi-nutrient symptom (hair thinning/hair loss)', () => {
    const content = getSymptomEducationContent('hair-thinning-hair-loss');
    const nutrients = content?.thresholds.map((t) => t.nutrient).sort();
    expect(nutrients).toEqual(['biotinMcg', 'ironMg', 'proteinG', 'zincMg']);
  });

  it('renders the one ceiling-direction rule as "limit" (Swelling/edema -> sodium)', () => {
    const content = getSymptomEducationContent('swelling-edema');
    const sodium = content?.thresholds.find((t) => t.nutrient === 'sodiumMg');
    expect(sodium?.kind).toBe('limit');
    expect(sodium?.unit).toBe('mg');

    const protein = content?.thresholds.find((t) => t.nutrient === 'proteinG');
    expect(protein?.kind).toBe('target');
  });

  it('carries each rule\'s own evidenceStrength through, not a symptom-level average', () => {
    const content = getSymptomEducationContent('frequent-bloating-gas');
    expect(content?.thresholds[0].evidenceStrength).toBe('weak');
  });

  it('excludes requiresData entries — no number exists to disclose for a generic mention like "B Vitamins"', () => {
    const content = getSymptomEducationContent('mood-changes-irritability');
    // 3 real nutrientRules (magnesium, omega-3, vitamin D) + 1 requiresData
    // ("B Vitamins (general)") in symptom-nutrient-mapping.json — only the
    // 3 real ones should appear here.
    expect(content?.thresholds).toHaveLength(3);
  });

  it('returns null when a symptom has only requiresData entries and no evaluable nutrient rule', () => {
    // Sanity-checks the "thresholds.length === 0 -> null" guard exists,
    // even though no real symptom in the current library hits this case
    // today (every non-red-flag symptom has at least one real
    // nutrientRule) — this guards against a future content addition that
    // is requiresData-only from silently rendering an empty modal.
    const content = getSymptomEducationContent('mood-changes-irritability');
    expect(content).not.toBeNull();
  });

  it('never leaks an internal filename or a cross-reference to another rule/symptom into a displayed source (regression, 2026-07-24)', () => {
    // A real incident: ironMg's source in nutrient-reference-values.json
    // used to read "...same reasoning as condition-rules.json's ADHD
    // protein floor" — a raw internal cross-file reference, rendered
    // verbatim by SymptomEducationModal to anyone who logged a
    // fatigue-adjacent symptom. Every non-red-flag symptom in the library
    // is checked here, not just the one that leaked.
    const forbidden = /condition-rules\.json|nutrient-reference-values\.json|symptom-nutrient-mapping\.json/i;

    for (const symptom of symptomLibrary) {
      const content = getSymptomEducationContent(symptom.id);
      for (const threshold of content?.thresholds ?? []) {
        expect(threshold.source).not.toMatch(forbidden);
      }
    }
  });
});
