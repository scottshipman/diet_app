import { nutrientReferenceValues, symptomLibrary, symptomNutrientMapping } from '../index';

/**
 * `symptomNutrientMapping` is hand-authored JSON cast via `as
 * SymptomMapping[]` — TypeScript checks the shape, not that every
 * `nutrient` string is actually a valid, referenceable NutrientKey, or
 * that every symptomId actually joins to symptom-library.json. A typo in
 * either would silently produce nothing (evaluateSymptomCorrelations
 * quietly drops an unmapped nutrient rather than throwing), so this is a
 * content-integrity test, not a behavior test — it exists purely to catch
 * that class of mistake at test time instead of at runtime.
 */
describe('symptom-nutrient-mapping.json integrity', () => {
  it('has exactly one mapping entry per symptom-library.json symptom, no gaps or extras', () => {
    const librarySymptomIds = symptomLibrary.map((s) => s.id).sort();
    const mappingSymptomIds = symptomNutrientMapping.map((m) => m.symptomId).sort();
    expect(mappingSymptomIds).toEqual(librarySymptomIds);
  });

  it('every nutrientRule references a nutrient with a real entry in nutrient-reference-values.json', () => {
    for (const mapping of symptomNutrientMapping) {
      for (const rule of mapping.nutrientRules) {
        expect(nutrientReferenceValues[rule.nutrient]).toBeDefined();
      }
    }
  });

  it('matches isRedFlag against symptom-library.json for every symptom', () => {
    const isRedFlagById = new Map(symptomLibrary.map((s) => [s.id, s.isRedFlag]));
    for (const mapping of symptomNutrientMapping) {
      expect(mapping.isRedFlag).toBe(isRedFlagById.get(mapping.symptomId));
    }
  });

  it('every red-flag symptom has empty nutrientRules and requiresData — bypassed by construction', () => {
    for (const mapping of symptomNutrientMapping.filter((m) => m.isRedFlag)) {
      expect(mapping.nutrientRules).toEqual([]);
      expect(mapping.requiresData).toEqual([]);
    }
  });

  it('every non-red-flag symptom has at least one nutrientRule or requiresData entry — never silently empty', () => {
    for (const mapping of symptomNutrientMapping.filter((m) => !m.isRedFlag)) {
      expect(mapping.nutrientRules.length + mapping.requiresData.length).toBeGreaterThan(0);
    }
  });

  it('every nutrientRule has a non-empty associationSource, distinct from the shared numeric-target source (regression, 2026-07-29 — the `as SymptomMapping[]` cast in content/index.ts does not enforce this at compile time, so a missing entry would only surface as "Association source: undefined" at runtime)', () => {
    for (const mapping of symptomNutrientMapping) {
      for (const rule of mapping.nutrientRules) {
        expect(typeof rule.associationSource).toBe('string');
        expect(rule.associationSource.length).toBeGreaterThan(0);
        // Catches the exact failure mode this field exists to prevent: the
        // association citation collapsing into (or being left as a copy
        // of) the numeric-target source, which would re-conflate the two
        // claims this split was meant to separate.
        expect(rule.associationSource).not.toBe(nutrientReferenceValues[rule.nutrient]?.source);
      }
    }
  });

  it('sodium is the only nutrient checked in both directions across different symptoms (an intentional exception, not a typo)', () => {
    const directionsByNutrient = new Map<string, Set<string>>();
    for (const mapping of symptomNutrientMapping) {
      for (const rule of mapping.nutrientRules) {
        const set = directionsByNutrient.get(rule.nutrient) ?? new Set<string>();
        set.add(rule.direction);
        directionsByNutrient.set(rule.nutrient, set);
      }
    }
    const dualDirectionNutrients = Array.from(directionsByNutrient.entries())
      .filter(([, dirs]) => dirs.size > 1)
      .map(([nutrient]) => nutrient);
    expect(dualDirectionNutrients).toEqual(['sodiumMg']);
  });
});
