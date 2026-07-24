import { unitForNutrient } from '../nutrientUnits';

describe('unitForNutrient', () => {
  it('infers kcal for calories, the one nutrient with no unit suffix', () => {
    expect(unitForNutrient('calories')).toBe('kcal');
  });

  it('infers mg/mcg/g from each NutrientKey\'s own naming suffix', () => {
    expect(unitForNutrient('sodiumMg')).toBe('mg');
    expect(unitForNutrient('vitaminB12Mcg')).toBe('mcg');
    expect(unitForNutrient('fiberG')).toBe('g');
  });
});
