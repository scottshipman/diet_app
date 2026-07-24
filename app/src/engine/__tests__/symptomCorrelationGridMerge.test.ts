import { mergeSymptomCorrelationsIntoGrid } from '../micronutrients';
import type { GroupedSymptomNutrientCorrelation, MicronutrientGridItem } from '../types';

function gridItem(overrides: Partial<MicronutrientGridItem> = {}): MicronutrientGridItem {
  return {
    nutrient: 'ironMg',
    label: 'Iron',
    value: 10,
    limit: 18,
    percentOfLimit: 0.56,
    status: 'caution',
    source: 'NIH ODS Iron Fact Sheet',
    fromConditionRule: false,
    ...overrides,
  };
}

function correlation(overrides: Partial<GroupedSymptomNutrientCorrelation> = {}): GroupedSymptomNutrientCorrelation {
  return {
    nutrient: 'zincMg',
    label: 'Zinc',
    direction: 'floor',
    value: 3,
    limit: 11,
    percentOfLimit: 0.27,
    status: 'caution',
    evidenceStrength: 'moderate',
    fact: 'Zinc intake has averaged 27% of the typical adequate range (3 of 11)',
    relatedSymptomNames: ['Hair thinning / hair loss'],
    ...overrides,
  };
}

describe('mergeSymptomCorrelationsIntoGrid', () => {
  it('leaves an existing grid row\'s value/limit/status untouched — the grid\'s own reference always wins', () => {
    const grid = [gridItem({ nutrient: 'ironMg', value: 10, limit: 18, status: 'caution' })];
    const merged = mergeSymptomCorrelationsIntoGrid(
      grid,
      [correlation({ nutrient: 'ironMg', value: 999, limit: 999, status: 'caution' })],
    );

    expect(merged).toHaveLength(1);
    expect(merged[0].value).toBe(10);
    expect(merged[0].limit).toBe(18);
    expect(merged[0].status).toBe('caution');
    // No symptom-naming field on the item at all (removed 2026-07-24 —
    // see app/README.md "Nutrient caption notes") — this function only
    // ever decides which rows appear, never attaches symptom text.
    expect(merged[0]).not.toHaveProperty('relatedSymptoms');
  });

  it('appends a new row for a correlation nutrient not already in the grid', () => {
    const grid = [gridItem({ nutrient: 'ironMg' })];
    const merged = mergeSymptomCorrelationsIntoGrid(grid, [correlation({ nutrient: 'zincMg' })]);

    expect(merged).toHaveLength(2);
    const zincRow = merged.find((r) => r.nutrient === 'zincMg');
    expect(zincRow).toBeDefined();
    expect(zincRow?.fromConditionRule).toBe(false);
    expect(zincRow).not.toHaveProperty('relatedSymptoms');
  });

  it('does not merge a "fits" correlation — only noteworthy ("caution") ones are shown', () => {
    const grid = [gridItem({ nutrient: 'ironMg' })];
    const merged = mergeSymptomCorrelationsIntoGrid(grid, [correlation({ nutrient: 'zincMg', status: 'fits' })]);

    expect(merged).toHaveLength(1);
    expect(merged.some((r) => r.nutrient === 'zincMg')).toBe(false);
  });

  it('leaves the grid unchanged when there are no correlations', () => {
    const grid = [gridItem()];
    expect(mergeSymptomCorrelationsIntoGrid(grid, [])).toEqual(grid);
  });

  it('leaves other grid rows untouched', () => {
    const grid = [gridItem({ nutrient: 'ironMg' }), gridItem({ nutrient: 'calciumMg', label: 'Calcium' })];
    const merged = mergeSymptomCorrelationsIntoGrid(grid, [correlation({ nutrient: 'ironMg' })]);

    const calciumRow = merged.find((r) => r.nutrient === 'calciumMg');
    expect(calciumRow).toEqual(gridItem({ nutrient: 'calciumMg', label: 'Calcium' }));
  });
});
