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

/** Name of the FTS5 virtual table used for free-text description search. */
export const USDA_SNAPSHOT_FTS_TABLE = 'foods_fts';
export const USDA_SNAPSHOT_FOODS_TABLE = 'foods';
