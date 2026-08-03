import { createReadStream, existsSync, mkdirSync, readdirSync, unlinkSync } from 'node:fs';
import path from 'node:path';
import { DatabaseSync, type StatementSync } from 'node:sqlite';
import { parse } from 'csv-parse';

import { OMEGA_3_NUTRIENT_NUMBERS, USDA_NUTRIENT_NUMBERS } from '../config/nutrientMap';
import {
  USDA_SNAPSHOT_NUTRIENT_FIELDS,
  assertIsUsdaSnapshotNutrientField,
  type UsdaSnapshotNutrientField,
} from '../config/usdaSnapshotSchema';

type NutrientField = keyof typeof USDA_NUTRIENT_NUMBERS;

const NUMBER_TO_FIELD = new Map<string, NutrientField>(
  (Object.entries(USDA_NUTRIENT_NUMBERS) as [NutrientField, string][]).map(([field, number]) => [number, field]),
);
const OMEGA_3_NUMBERS = new Set<string>(OMEGA_3_NUTRIENT_NUMBERS);

// Committing every row individually is the dominant cost on a
// multi-million-row CSV; batching into periodic transactions is the
// standard SQLite bulk-load technique and is what keeps this a
// minutes-not-hours job.
const BATCH_SIZE = 20_000;

export type UsdaSnapshotDataType = 'branded_food' | 'foundation_food' | 'sr_legacy_food';

export interface UsdaSnapshotSource {
  dataDir: string;
  dataType: UsdaSnapshotDataType;
}

export interface BuildResult {
  foodCount: number;
}

/**
 * Recursively locates a named CSV file under `rootDir` — USDA's release
 * zips extract into a dated subdirectory (e.g.
 * `FoodData_Central_branded_food_csv_2026-04-30/`), not flat at the zip
 * root, so callers shouldn't assume an exact path.
 */
function findCsvFile(rootDir: string, fileName: string): string {
  const stack = [rootDir];
  while (stack.length > 0) {
    const dir = stack.pop();
    if (!dir) {
      continue;
    }
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        stack.push(full);
      } else if (entry.name.toLowerCase() === fileName.toLowerCase()) {
        return full;
      }
    }
  }
  throw new Error(`Could not find ${fileName} anywhere under ${rootDir}`);
}

async function forEachCsvRow(filePath: string, onRow: (row: Record<string, string>) => void): Promise<void> {
  const parser = createReadStream(filePath).pipe(
    parse({ columns: true, skip_empty_lines: true, relax_column_count: true, bom: true }),
  );
  for await (const record of parser as AsyncIterable<Record<string, string>>) {
    onRow(record);
  }
}

/**
 * `nutrient.csv`'s `nutrient_nbr` is the same stable USDA SR/legacy
 * nutrient code `nutrientMap.ts` keys off of; `id` is the FDC-internal key
 * `food_nutrient.csv` rows actually reference. This resolves id -> our
 * field name (or 'omega3G' for any of the four omega-3 constituents,
 * which get summed rather than assigned — same as mapNutrients() does for
 * the live API path).
 */
async function buildNutrientIdToFieldMap(nutrientCsvPath: string): Promise<Map<string, UsdaSnapshotNutrientField>> {
  const idToField = new Map<string, UsdaSnapshotNutrientField>();
  await forEachCsvRow(nutrientCsvPath, (row) => {
    const number = row.nutrient_nbr;
    const id = row.id;
    if (!number || !id) {
      return;
    }
    const field = NUMBER_TO_FIELD.get(number);
    if (field) {
      idToField.set(id, field);
    } else if (OMEGA_3_NUMBERS.has(number)) {
      idToField.set(id, 'omega3G');
    }
  });
  return idToField;
}

/**
 * Builds a single-file SQLite snapshot of USDA FoodData Central data from
 * one or more already-downloaded/extracted CSV releases (see
 * usdaSnapshotDownload.ts for obtaining them). Read back at request time by
 * usdaClient.ts's snapshot path, which replaces live per-request FDC calls
 * with a query against this file — see that file's doc comment for the
 * full rationale.
 *
 * Only projects the fields the app actually reads: `fdc_id`,
 * `description`, `data_type` (which source this row came from), free-text
 * `ingredients`/`brand` (Branded Foods only — see below; kept as raw text,
 * not precomputed flags, so a heuristic change never requires rebuilding
 * the snapshot), and the nutrient amounts `USDA_NUTRIENT_NUMBERS`/
 * `OMEGA_3_NUTRIENT_NUMBERS` map to.
 *
 * Branded Foods is the only USDA data type with label-declared added sugar
 * and free-text ingredients (needed for `ingredientFlags.ts`'s allergen/dye
 * heuristic) — Foundation/SR Legacy rows simply never get an `ingredients`/
 * `brand` value (stay `NULL`), which the existing reader code already
 * handles gracefully (`inferIngredientFlags(null)` returns all-false,
 * `combineDescriptionAndBrand(description, null)` returns the description
 * unchanged). Owner-confirmed tradeoff (2026-07-22): Foundation/SR Legacy's
 * far more complete micronutrient panels (lab-tested, not limited to what a
 * manufacturer chooses to declare) are worth that gap — see
 * backend/README.md "USDA snapshot ingestion" for the full reasoning.
 */
export async function buildUsdaSnapshot(sources: UsdaSnapshotSource[], outPath: string): Promise<BuildResult> {
  if (existsSync(outPath)) {
    unlinkSync(outPath);
  }
  mkdirSync(path.dirname(outPath), { recursive: true });

  const db = new DatabaseSync(outPath);
  try {
    // One-time bulk load, not a durable serving file until the process
    // exits cleanly — trading crash-safety for load speed is the right
    // call here (a failed run is just re-run from scratch).
    db.exec('PRAGMA synchronous = OFF');
    db.exec('PRAGMA journal_mode = MEMORY');

    const columnsSql = USDA_SNAPSHOT_NUTRIENT_FIELDS.map((field) => `"${field}" REAL NOT NULL DEFAULT 0`).join(
      ',\n        ',
    );
    db.exec(`
      CREATE TABLE foods (
        fdc_id INTEGER PRIMARY KEY,
        description TEXT NOT NULL,
        data_type TEXT NOT NULL,
        ingredients TEXT,
        brand TEXT,
        ${columnsSql}
      );
      CREATE VIRTUAL TABLE foods_fts USING fts5(description, content='foods', content_rowid='fdc_id');
    `);

    console.log('Pass 1/4: nutrient.csv from every source (id -> nutrient number)');
    const idToField = new Map<string, UsdaSnapshotNutrientField>();
    for (const source of sources) {
      const sourceMap = await buildNutrientIdToFieldMap(findCsvFile(source.dataDir, 'nutrient.csv'));
      for (const [id, field] of sourceMap) {
        idToField.set(id, field);
      }
    }

    console.log('Pass 2/4: food.csv from every source (-> foods + foods_fts)');
    const insertFood = db.prepare('INSERT OR IGNORE INTO foods (fdc_id, description, data_type) VALUES (?, ?, ?)');
    const insertFts = db.prepare('INSERT INTO foods_fts (rowid, description) VALUES (?, ?)');
    let foodCount = 0;
    for (const source of sources) {
      db.exec('BEGIN');
      await forEachCsvRow(findCsvFile(source.dataDir, 'food.csv'), (row) => {
        // Defensive only — each release's food.csv should already be
        // entirely its own expected data_type.
        if (row.data_type && row.data_type !== source.dataType) {
          return;
        }
        const fdcId = Number(row.fdc_id);
        const description = row.description ?? '';
        if (!Number.isFinite(fdcId) || !description) {
          return;
        }
        const result = insertFood.run(fdcId, description, source.dataType);
        if (result.changes > 0) {
          insertFts.run(fdcId, description);
          foodCount += 1;
          if (foodCount % BATCH_SIZE === 0) {
            db.exec('COMMIT');
            db.exec('BEGIN');
            console.log(`  ...${foodCount} foods`);
          }
        }
      });
      db.exec('COMMIT');
    }

    console.log('Pass 3/4: branded_food.csv (ingredients + brand — Branded Foods source only)');
    // `brand` isn't part of foods_fts — it's stored purely to disambiguate
    // display text at read time (see usdaClient.ts's
    // combineDescriptionAndBrand()), for real products that legitimately
    // share an identical generic `description` (e.g. many different
    // manufacturers' "CHICKEN NUGGETS"). Foundation/SR Legacy have no
    // equivalent file — their rows simply keep ingredients/brand NULL.
    const brandedSource = sources.find((s) => s.dataType === 'branded_food');
    if (brandedSource) {
      const updateIngredientsAndBrand = db.prepare('UPDATE foods SET ingredients = ?, brand = ? WHERE fdc_id = ?');
      let ingredientRows = 0;
      db.exec('BEGIN');
      await forEachCsvRow(findCsvFile(brandedSource.dataDir, 'branded_food.csv'), (row) => {
        const fdcId = Number(row.fdc_id);
        if (!Number.isFinite(fdcId)) {
          return;
        }
        const brand = row.brand_owner || row.brand_name || null;
        if (!row.ingredients && !brand) {
          return;
        }
        updateIngredientsAndBrand.run(row.ingredients || null, brand, fdcId);
        ingredientRows += 1;
        if (ingredientRows % BATCH_SIZE === 0) {
          db.exec('COMMIT');
          db.exec('BEGIN');
          console.log(`  ...${ingredientRows} branded_food rows`);
        }
      });
      db.exec('COMMIT');
    } else {
      console.log('  (skipped — no Branded Foods source provided)');
    }

    console.log('Pass 4/4: food_nutrient.csv from every source (nutrient amounts)');
    const updateStmts = new Map<UsdaSnapshotNutrientField, StatementSync>(
      USDA_SNAPSHOT_NUTRIENT_FIELDS.map((field) => {
        // Not reachable today (field always comes from this fixed array),
        // but asserted anyway so this SQL interpolation can never become
        // injectable if a future change reads `field` from external input
        // instead — see assertIsUsdaSnapshotNutrientField's doc comment.
        assertIsUsdaSnapshotNutrientField(field);
        return [field, db.prepare(`UPDATE foods SET "${field}" = "${field}" + ? WHERE fdc_id = ?`)];
      }),
    );
    for (const source of sources) {
      let scannedNutrientRows = 0;
      let matchedNutrientRows = 0;
      db.exec('BEGIN');
      await forEachCsvRow(findCsvFile(source.dataDir, 'food_nutrient.csv'), (row) => {
        scannedNutrientRows += 1;
        const field = idToField.get(row.nutrient_id ?? '');
        if (field) {
          const fdcId = Number(row.fdc_id);
          const amount = Number(row.amount);
          if (Number.isFinite(fdcId) && Number.isFinite(amount)) {
            updateStmts.get(field)?.run(amount, fdcId);
            matchedNutrientRows += 1;
          }
        }
        if (scannedNutrientRows % (BATCH_SIZE * 5) === 0) {
          db.exec('COMMIT');
          db.exec('BEGIN');
          console.log(`  ...[${source.dataType}] ${scannedNutrientRows} rows scanned, ${matchedNutrientRows} matched`);
        }
      });
      db.exec('COMMIT');
    }

    db.exec('ANALYZE');
    return { foodCount };
  } finally {
    db.close();
  }
}
