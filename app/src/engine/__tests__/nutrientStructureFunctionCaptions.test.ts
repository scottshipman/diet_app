import { NUTRIENT_STRUCTURE_FUNCTION_CAPTIONS } from '../nutrientStructureFunctionCaptions';
import { nutrientReferenceValues } from '../../content';

describe('NUTRIENT_STRUCTURE_FUNCTION_CAPTIONS', () => {
  it('covers every nutrient NutrientGauge can ever be asked to render (all of nutrient-reference-values.json)', () => {
    const referenceKeys = Object.keys(nutrientReferenceValues).sort();
    const captionKeys = Object.keys(NUTRIENT_STRUCTURE_FUNCTION_CAPTIONS).sort();
    expect(captionKeys).toEqual(referenceKeys);
  });

  it('never mentions a symptom, diagnosis, disease, treatment, or cure — structure/function claims only', () => {
    const forbidden = /symptom|diagnos|disease|treat|cure|fatigue|deficiency/i;
    for (const [nutrient, caption] of Object.entries(NUTRIENT_STRUCTURE_FUNCTION_CAPTIONS)) {
      expect(caption).not.toMatch(forbidden);
      expect(caption?.toLowerCase()).toMatch(/support/);
      void nutrient;
    }
  });
});
