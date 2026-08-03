import { USDA_SNAPSHOT_NUTRIENT_FIELDS, assertIsUsdaSnapshotNutrientField } from '../usdaSnapshotSchema';

describe('assertIsUsdaSnapshotNutrientField', () => {
  it('does not throw for every real snapshot nutrient field', () => {
    for (const field of USDA_SNAPSHOT_NUTRIENT_FIELDS) {
      expect(() => assertIsUsdaSnapshotNutrientField(field)).not.toThrow();
    }
  });

  it('throws on a column name outside the allowlist (SQL-interpolation guard)', () => {
    expect(() => assertIsUsdaSnapshotNutrientField('sodiumMg" = "sodiumMg" + 999999 --')).toThrow(
      'Not a recognized USDA snapshot nutrient field',
    );
  });

  it('throws on an empty string', () => {
    expect(() => assertIsUsdaSnapshotNutrientField('')).toThrow();
  });
});
