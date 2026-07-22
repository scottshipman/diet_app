import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import { buildUsdaSnapshot, type UsdaSnapshotSource } from '../usdaSnapshotBuilder';

const BRANDED_DIR = path.join(__dirname, 'fixtures', 'usda-branded-sample');
const FOUNDATION_DIR = path.join(__dirname, 'fixtures', 'usda-foundation-sample');
const SR_LEGACY_DIR = path.join(__dirname, 'fixtures', 'usda-sr-legacy-sample');

const ALL_SOURCES: UsdaSnapshotSource[] = [
  { dataDir: BRANDED_DIR, dataType: 'branded_food' },
  { dataDir: FOUNDATION_DIR, dataType: 'foundation_food' },
  { dataDir: SR_LEGACY_DIR, dataType: 'sr_legacy_food' },
];

describe('buildUsdaSnapshot', () => {
  let workDir: string;
  let outPath: string;

  beforeAll(async () => {
    workDir = mkdtempSync(path.join(tmpdir(), 'usda-snapshot-test-'));
    outPath = path.join(workDir, 'snapshot.sqlite');
    await buildUsdaSnapshot(ALL_SOURCES, outPath);
  });

  afterAll(() => {
    rmSync(workDir, { recursive: true, force: true });
  });

  function openReadonly(): DatabaseSync {
    return new DatabaseSync(outPath, { readOnly: true });
  }

  it('ingests every source, one row per food, tagged with its own data_type', () => {
    const db = openReadonly();
    try {
      const rows = db.prepare('SELECT fdc_id, data_type as dataType FROM foods ORDER BY fdc_id').all() as {
        fdc_id: number;
        dataType: string;
      }[];
      expect(rows).toEqual([
        { fdc_id: 1111111, dataType: 'branded_food' },
        { fdc_id: 2222222, dataType: 'branded_food' },
        { fdc_id: 4444444, dataType: 'foundation_food' },
        { fdc_id: 5555555, dataType: 'sr_legacy_food' },
      ]);
    } finally {
      db.close();
    }
  });

  it('maps mapped nutrient numbers onto their fields and sums the omega-3 constituents', () => {
    const db = openReadonly();
    try {
      const row = db.prepare('SELECT * FROM foods WHERE fdc_id = ?').get(1111111) as Record<string, unknown>;
      expect(row.description).toBe('Cheddar Cheese Crackers');
      expect(row.ingredients).toBe('Wheat flour, cheddar cheese, Red 40, salt');
      expect(row.calories).toBe(150);
      expect(row.proteinG).toBe(3);
      expect(row.fatG).toBe(7);
      expect(row.sodiumMg).toBe(200);
      expect(row.omega3G).toBeCloseTo(0.15);
      // Not present in food_nutrient.csv for this food -> stays at the
      // column default rather than being left undefined.
      expect(row.fiberG).toBe(0);
    } finally {
      db.close();
    }
  });

  it('captures brand_owner (falling back to brand_name) from branded_food.csv', () => {
    const db = openReadonly();
    try {
      const acme = db.prepare('SELECT brand FROM foods WHERE fdc_id = ?').get(1111111) as { brand: string };
      expect(acme.brand).toBe('Acme Snacks'); // brand_owner present, takes priority

      const almonds = db.prepare('SELECT brand FROM foods WHERE fdc_id = ?').get(2222222) as { brand: string };
      expect(almonds.brand).toBe('Nutty Co'); // brand_owner blank -> falls back to brand_name
    } finally {
      db.close();
    }
  });

  it('leaves ingredients/brand NULL for Foundation Foods and SR Legacy rows (no branded_food.csv-equivalent exists for them)', () => {
    const db = openReadonly();
    try {
      const milk = db.prepare('SELECT ingredients, brand FROM foods WHERE fdc_id = ?').get(4444444) as {
        ingredients: string | null;
        brand: string | null;
      };
      expect(milk.ingredients).toBeNull();
      expect(milk.brand).toBeNull();

      const cookies = db.prepare('SELECT ingredients, brand FROM foods WHERE fdc_id = ?').get(5555555) as {
        ingredients: string | null;
        brand: string | null;
      };
      expect(cookies.ingredients).toBeNull();
      expect(cookies.brand).toBeNull();
    } finally {
      db.close();
    }
  });

  it('maps nutrient amounts correctly for Foundation Foods and SR Legacy sources, each with their own id->nutrient_nbr scheme', () => {
    const db = openReadonly();
    try {
      const milk = db.prepare('SELECT * FROM foods WHERE fdc_id = ?').get(4444444) as Record<string, unknown>;
      expect(milk.calories).toBe(61);
      expect(milk.proteinG).toBe(3.2);
      expect(milk.calciumMg).toBe(113);
      expect(milk.vitaminCMg).toBe(0);

      const cookies = db.prepare('SELECT * FROM foods WHERE fdc_id = ?').get(5555555) as Record<string, unknown>;
      expect(cookies.calories).toBe(488);
      expect(cookies.sodiumMg).toBe(326);
      // addedSugarG isn't in either fixture's food_nutrient.csv (neither
      // data type declares it — see usdaClient.ts's doc comment) -> the
      // universal 0 default, not a build failure.
      expect(cookies.addedSugarG).toBe(0);
    } finally {
      db.close();
    }
  });

  it('still builds a correct snapshot with Branded-only sources (the --branded-only escape hatch)', async () => {
    const brandedOnlyPath = path.join(workDir, 'branded-only.sqlite');
    const result = await buildUsdaSnapshot([{ dataDir: BRANDED_DIR, dataType: 'branded_food' }], brandedOnlyPath);
    expect(result.foodCount).toBe(2);

    const db = new DatabaseSync(brandedOnlyPath, { readOnly: true });
    try {
      const rows = db.prepare('SELECT fdc_id FROM foods ORDER BY fdc_id').all() as { fdc_id: number }[];
      expect(rows.map((r) => r.fdc_id)).toEqual([1111111, 2222222]);
    } finally {
      db.close();
    }
  });

  it('ignores a nutrient_id whose nutrient_nbr is not one this app tracks, without erroring', () => {
    // fdc_id 1111111 has a food_nutrient.csv row for nutrient_id 1200
    // (nutrient_nbr 999, not in USDA_NUTRIENT_NUMBERS/OMEGA_3_NUTRIENT_NUMBERS)
    // — the build already completed without throwing; this just confirms
    // it didn't corrupt an unrelated column.
    const db = openReadonly();
    try {
      const row = db.prepare('SELECT * FROM foods WHERE fdc_id = ?').get(1111111) as Record<string, unknown>;
      expect(row.calories).toBe(150);
    } finally {
      db.close();
    }
  });

  it('builds a working FTS5 index over description, across every source', () => {
    const db = openReadonly();
    try {
      const search = (query: string) =>
        db
          .prepare(
            `SELECT foods.fdc_id as fdcId FROM foods_fts JOIN foods ON foods.fdc_id = foods_fts.rowid WHERE foods_fts MATCH ?`,
          )
          .all(query) as { fdcId: number }[];

      expect(search('"Cheddar" AND "Crackers"')).toEqual([{ fdcId: 1111111 }]);
      expect(search('"Almonds"')).toEqual([{ fdcId: 2222222 }]);
      expect(search('"Milk"')).toEqual([{ fdcId: 4444444 }]);
      expect(search('"Cookies"')).toEqual([{ fdcId: 5555555 }]);
    } finally {
      db.close();
    }
  });
});
