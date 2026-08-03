import { USDA_NUTRIENT_NUMBERS } from './nutrientMap';

/**
 * Column names for the ingested USDA Branded Foods snapshot's `foods`
 * table nutrient fields — every `USDA_NUTRIENT_NUMBERS` key plus the
 * derived `omega3G` total (summed from `OMEGA_3_NUTRIENT_NUMBERS` at
 * ingestion time, same as `mapNutrients()` does for the live API path).
 * Shared by `usdaSnapshotBuilder.ts` (writes these columns) and
 * `usdaClient.ts`'s snapshot reader (reads them back into
 * `UsdaNutrientProfile`) so the two can never drift out of sync — add a
 * nutrient to `nutrientMap.ts` and both sides pick it up automatically.
 */
export const USDA_SNAPSHOT_NUTRIENT_FIELDS = [
  ...(Object.keys(USDA_NUTRIENT_NUMBERS) as (keyof typeof USDA_NUTRIENT_NUMBERS)[]),
  'omega3G' as const,
];

export type UsdaSnapshotNutrientField = (typeof USDA_SNAPSHOT_NUTRIENT_FIELDS)[number];

const USDA_SNAPSHOT_NUTRIENT_FIELD_SET: Set<string> = new Set(USDA_SNAPSHOT_NUTRIENT_FIELDS);

/**
 * Runtime allowlist check, co-located with the source-of-truth array so
 * they can't drift apart. `UsdaSnapshotNutrientField`'s compile-time
 * typing already constrains every current call site, but any column name
 * that ends up interpolated into a SQL string (usdaSnapshotBuilder.ts)
 * should assert through this first — the guard against a future refactor
 * that reads a field name from untyped input (e.g. a raw CSV column)
 * instead of iterating this array directly.
 */
export function assertIsUsdaSnapshotNutrientField(field: string): asserts field is UsdaSnapshotNutrientField {
  if (!USDA_SNAPSHOT_NUTRIENT_FIELD_SET.has(field)) {
    throw new Error(`Not a recognized USDA snapshot nutrient field: ${field}`);
  }
}

/** Name of the FTS5 virtual table used for free-text description search. */
export const USDA_SNAPSHOT_FTS_TABLE = 'foods_fts';
export const USDA_SNAPSHOT_FOODS_TABLE = 'foods';
