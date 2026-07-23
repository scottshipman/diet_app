import { OMEGA_3_NUTRIENT_NUMBERS, USDA_NUTRIENT_NUMBERS } from '../config/nutrientMap';
import { USDA_SNAPSHOT_NUTRIENT_FIELDS } from '../config/usdaSnapshotSchema';
import { inferIngredientFlags } from './ingredientFlags';
import { getUsdaSnapshotDb } from './usdaSnapshotStore';
import { invokeUsdaSnapshotReader } from './usdaSnapshotReaderClient';

const USDA_BASE_URL = 'https://api.nal.usda.gov/fdc/v1';

export interface UsdaFoodSummary {
  fdcId: number;
  description: string;
}

export interface UsdaNutrientProfile {
  calories: number;
  sodiumMg: number;
  potassiumMg: number;
  phosphorusMg: number;
  saturatedFatG: number;
  transFatG: number;
  addedSugarG: number;
  fiberG: number;
  proteinG: number;
  omega3G: number;
  carbsG: number;
  fatG: number;
  ironMg: number;
  vitaminDMcg: number;
  calciumMg: number;
  zincMg: number;
  biotinMcg: number;
  vitaminAMcg: number;
  vitaminCMg: number;
  vitaminKMcg: number;
  vitaminB12Mcg: number;
  vitaminB6Mg: number;
  folateMcg: number;
  magnesiumMg: number;
  riboflavinMg: number;
  niacinMg: number;
  containsArtificialDyes: boolean;
  containsArtificialPreservatives: boolean;
  containsAlcohol: boolean;
}

export interface UsdaFoodDetail extends UsdaFoodSummary {
  profile: UsdaNutrientProfile;
}

interface FdcNutrientEntry {
  nutrient?: { number?: string };
  amount?: number;
}

interface FdcSearchResultItem {
  fdcId: number;
  description: string;
  brandOwner?: string;
  brandName?: string;
  dataType?: string;
}

interface FdcSearchResponse {
  foods?: FdcSearchResultItem[];
}

/**
 * Branded Foods' `description` is very often a generic product name
 * (e.g. "CHICKEN NUGGETS") shared verbatim across dozens of real,
 * distinct products from different manufacturers — a real search result
 * list otherwise renders as the same text repeated many times with no
 * way to tell entries apart (owner-reported live, 2026-07-22). Appending
 * the brand disambiguates without changing either the client's
 * `FoodSummary` shape or the search result count. Shared by both the live
 * path (below) and the snapshot path's reader, so a rebuilt snapshot
 * can't reintroduce this bug once it's ingested.
 */
export function combineDescriptionAndBrand(description: string, brand: string | null | undefined): string {
  if (!brand) {
    return description;
  }
  if (description.toLowerCase().includes(brand.toLowerCase())) {
    return description;
  }
  return `${description} — ${brand}`;
}

/**
 * Foundation Foods/SR Legacy results (added 2026-07-22 alongside Branded —
 * see usdaSnapshotBuilder.ts's doc comment) have no brand to disambiguate
 * with, but the resulting bare description ("Milk, whole, 3.25% milkfat")
 * could otherwise look like a data gap rather than what it is: the
 * generic/reference entry for that food, usually with a *more* complete
 * nutrient panel than a same-named Branded item, not less.
 */
export function applyGenericSuffix(description: string, isBranded: boolean): string {
  return isBranded ? description : `${description} (Generic)`;
}

function disambiguatedDescription(food: FdcSearchResultItem): string {
  const withBrand = combineDescriptionAndBrand(food.description, food.brandOwner || food.brandName);
  return applyGenericSuffix(withBrand, food.dataType === 'Branded');
}

interface FdcFoodDetailResponse {
  fdcId: number;
  description: string;
  dataType?: string;
  ingredients?: string;
  foodNutrients?: FdcNutrientEntry[];
}

function findNutrientAmount(nutrients: FdcNutrientEntry[], nutrientNumber: string): number {
  const entry = nutrients.find((n) => n.nutrient?.number === nutrientNumber);
  return entry?.amount ?? 0;
}

function mapNutrients(detail: FdcFoodDetailResponse): UsdaNutrientProfile {
  const nutrients = detail.foodNutrients ?? [];

  const omega3G = OMEGA_3_NUTRIENT_NUMBERS.reduce(
    (sum, nutrientNumber) => sum + findNutrientAmount(nutrients, nutrientNumber),
    0,
  );

  return {
    calories: findNutrientAmount(nutrients, USDA_NUTRIENT_NUMBERS.calories),
    proteinG: findNutrientAmount(nutrients, USDA_NUTRIENT_NUMBERS.proteinG),
    fatG: findNutrientAmount(nutrients, USDA_NUTRIENT_NUMBERS.fatG),
    carbsG: findNutrientAmount(nutrients, USDA_NUTRIENT_NUMBERS.carbsG),
    fiberG: findNutrientAmount(nutrients, USDA_NUTRIENT_NUMBERS.fiberG),
    addedSugarG: findNutrientAmount(nutrients, USDA_NUTRIENT_NUMBERS.addedSugarG),
    calciumMg: findNutrientAmount(nutrients, USDA_NUTRIENT_NUMBERS.calciumMg),
    ironMg: findNutrientAmount(nutrients, USDA_NUTRIENT_NUMBERS.ironMg),
    sodiumMg: findNutrientAmount(nutrients, USDA_NUTRIENT_NUMBERS.sodiumMg),
    potassiumMg: findNutrientAmount(nutrients, USDA_NUTRIENT_NUMBERS.potassiumMg),
    phosphorusMg: findNutrientAmount(nutrients, USDA_NUTRIENT_NUMBERS.phosphorusMg),
    saturatedFatG: findNutrientAmount(nutrients, USDA_NUTRIENT_NUMBERS.saturatedFatG),
    transFatG: findNutrientAmount(nutrients, USDA_NUTRIENT_NUMBERS.transFatG),
    vitaminDMcg: findNutrientAmount(nutrients, USDA_NUTRIENT_NUMBERS.vitaminDMcg),
    zincMg: findNutrientAmount(nutrients, USDA_NUTRIENT_NUMBERS.zincMg),
    // Biotin has no confidently-known USDA nutrient number mapped (see
    // nutrientMap.ts) — always 0 rather than risking a wrong nutrient's
    // value under biotin's name.
    biotinMcg: 0,
    vitaminAMcg: findNutrientAmount(nutrients, USDA_NUTRIENT_NUMBERS.vitaminAMcg),
    vitaminCMg: findNutrientAmount(nutrients, USDA_NUTRIENT_NUMBERS.vitaminCMg),
    vitaminKMcg: findNutrientAmount(nutrients, USDA_NUTRIENT_NUMBERS.vitaminKMcg),
    vitaminB12Mcg: findNutrientAmount(nutrients, USDA_NUTRIENT_NUMBERS.vitaminB12Mcg),
    vitaminB6Mg: findNutrientAmount(nutrients, USDA_NUTRIENT_NUMBERS.vitaminB6Mg),
    folateMcg: findNutrientAmount(nutrients, USDA_NUTRIENT_NUMBERS.folateMcg),
    magnesiumMg: findNutrientAmount(nutrients, USDA_NUTRIENT_NUMBERS.magnesiumMg),
    riboflavinMg: findNutrientAmount(nutrients, USDA_NUTRIENT_NUMBERS.riboflavinMg),
    niacinMg: findNutrientAmount(nutrients, USDA_NUTRIENT_NUMBERS.niacinMg),
    omega3G,
    ...inferIngredientFlags(detail.ingredients),
  };
}

/**
 * Public entry points.
 *
 * Phase 13: when `USDA_SNAPSHOT_READER_FUNCTION_NAME` is set (the deployed
 * api-handler always has this once the EFS-backed snapshot-reader Lambda
 * exists — see infra/lib/backend-stack.ts), a snapshot lookup is served by
 * synchronously invoking that Lambda, which reads the snapshot straight off
 * its EFS mount (no per-request S3 transfer — that's what makes this fast;
 * the old S3-download-into-/tmp path timed out on the real ~1.0GB file, see
 * backend/README.md's "Phase 13" section). Any failure (cold-start
 * slowness, a Lambda error, the reader being unreachable) falls back to the
 * live FoodData Central API below — the same "never a broken search"
 * posture this file has always had.
 *
 * When that env var isn't set (local dev, unit tests), this falls back to
 * the local-file snapshot path (usdaSnapshotStore.ts's
 * `USDA_SNAPSHOT_LOCAL_PATH`/S3 knobs) unchanged, then the live API.
 */
export async function searchUsdaFoods(query: string, apiKey: string): Promise<UsdaFoodSummary[]> {
  const readerFunctionName = process.env.USDA_SNAPSHOT_READER_FUNCTION_NAME;
  if (readerFunctionName) {
    try {
      return await invokeUsdaSnapshotReader<UsdaFoodSummary[]>(readerFunctionName, { operation: 'search', query });
    } catch (error) {
      console.warn(
        'USDA snapshot reader Lambda unavailable, falling back to live API:',
        error instanceof Error ? error.message : error,
      );
    }
  }

  const db = await getUsdaSnapshotDb();
  if (db) {
    return searchUsdaFoodsFromSnapshot(db, query);
  }
  return searchUsdaFoodsViaLiveApi(query, apiKey);
}

export async function getUsdaFoodDetail(fdcId: number, apiKey: string): Promise<UsdaFoodDetail | null> {
  const readerFunctionName = process.env.USDA_SNAPSHOT_READER_FUNCTION_NAME;
  if (readerFunctionName) {
    try {
      return await invokeUsdaSnapshotReader<UsdaFoodDetail | null>(readerFunctionName, { operation: 'detail', fdcId });
    } catch (error) {
      console.warn(
        'USDA snapshot reader Lambda unavailable, falling back to live API:',
        error instanceof Error ? error.message : error,
      );
    }
  }

  const db = await getUsdaSnapshotDb();
  if (db) {
    return getUsdaFoodDetailFromSnapshot(db, fdcId);
  }
  return getUsdaFoodDetailViaLiveApi(fdcId, apiKey);
}

/**
 * FTS5 MATCH syntax treats `"`, `*`, `:`, etc. specially — a raw user
 * query like `mac & cheese` or a lone `"` would otherwise throw a syntax
 * error instead of just finding no matches. Quoting each word neutralizes
 * that operator syntax while keeping simple multi-word AND semantics.
 */
function buildFtsQuery(query: string): string {
  const words = query.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) {
    return '""';
  }
  return words.map((word) => `"${word.replace(/"/g, '""')}"`).join(' AND ');
}

/** Exported for backend/src/handlers/usdaSnapshotReader.ts, which calls this
 * directly against its EFS-mounted snapshot — no Lambda-invoke indirection
 * needed on that side, it already has the DB open locally. */
export function searchUsdaFoodsFromSnapshot(db: import('node:sqlite').DatabaseSync, query: string): UsdaFoodSummary[] {
  const stmt = db.prepare(
    `SELECT foods.fdc_id as fdcId, foods.description as description, foods.brand as brand, foods.data_type as dataType
     FROM foods_fts JOIN foods ON foods.fdc_id = foods_fts.rowid
     WHERE foods_fts MATCH ? LIMIT 25`,
  );
  const rows = stmt.all(buildFtsQuery(query)) as {
    fdcId: number;
    description: string;
    brand: string | null;
    dataType: string;
  }[];
  return rows.map((row) => ({
    fdcId: row.fdcId,
    description: applyGenericSuffix(combineDescriptionAndBrand(row.description, row.brand), row.dataType === 'branded_food'),
  }));
}

/** Exported for backend/src/handlers/usdaSnapshotReader.ts — see the doc
 * comment on searchUsdaFoodsFromSnapshot above. */
export function getUsdaFoodDetailFromSnapshot(db: import('node:sqlite').DatabaseSync, fdcId: number): UsdaFoodDetail | null {
  const stmt = db.prepare('SELECT * FROM foods WHERE fdc_id = ?');
  const row = stmt.get(fdcId) as Record<string, unknown> | undefined;
  if (!row) {
    return null;
  }
  const nutrientFields = Object.fromEntries(
    USDA_SNAPSHOT_NUTRIENT_FIELDS.map((field) => [field, Number(row[field]) || 0]),
  );
  const profile = {
    ...nutrientFields,
    // Not in USDA_SNAPSHOT_NUTRIENT_FIELDS — see nutrientMap.ts's doc
    // comment on why biotin is omitted rather than mapped to a guessed
    // number; same always-0 fallback mapNutrients() uses on the live path.
    biotinMcg: 0,
    ...inferIngredientFlags(row.ingredients as string | null | undefined),
  } as UsdaNutrientProfile;
  return {
    fdcId: Number(row.fdc_id),
    description: applyGenericSuffix(
      combineDescriptionAndBrand(String(row.description), row.brand as string | null | undefined),
      row.data_type === 'branded_food',
    ),
    profile,
  };
}

/**
 * Branded Foods was the only data type searched here through Phase 6 (the
 * only one with label-declared added sugar and free-text ingredients — see
 * `ingredientFlags.ts`'s heuristic). Widened 2026-07-22 to also include
 * Foundation Foods/SR Legacy — see `usdaSnapshotBuilder.ts`'s doc comment
 * for the full reasoning (their far more complete micronutrient panels
 * outweigh losing added-sugar/ingredients data on those specific results,
 * an owner-confirmed tradeoff). Widened here too, not just on the snapshot
 * path, so search results don't silently differ depending on whether the
 * snapshot happens to be configured/reachable at request time.
 */
async function searchUsdaFoodsViaLiveApi(query: string, apiKey: string): Promise<UsdaFoodSummary[]> {
  const url = `${USDA_BASE_URL}/foods/search?api_key=${encodeURIComponent(apiKey)}`;
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      query,
      dataType: ['Branded', 'Foundation', 'SR Legacy'],
      pageSize: 25,
    }),
  });

  if (!response.ok) {
    throw new Error(`USDA FDC search failed: ${response.status} ${response.statusText}`);
  }

  const data = (await response.json()) as FdcSearchResponse;
  return (data.foods ?? []).map((food) => ({
    fdcId: food.fdcId,
    description: disambiguatedDescription(food),
  }));
}

async function getUsdaFoodDetailViaLiveApi(fdcId: number, apiKey: string): Promise<UsdaFoodDetail | null> {
  const url = `${USDA_BASE_URL}/food/${fdcId}?api_key=${encodeURIComponent(apiKey)}`;
  const response = await fetch(url);

  if (response.status === 404) {
    return null;
  }
  if (!response.ok) {
    throw new Error(`USDA FDC food detail failed: ${response.status} ${response.statusText}`);
  }

  const data = (await response.json()) as FdcFoodDetailResponse;
  return {
    fdcId: data.fdcId,
    description: applyGenericSuffix(data.description, data.dataType === 'Branded'),
    profile: mapNutrients(data),
  };
}
