import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const mockInvokeUsdaSnapshotReader = jest.fn();
jest.mock('../usdaSnapshotReaderClient', () => ({
  invokeUsdaSnapshotReader: (...args: unknown[]) => mockInvokeUsdaSnapshotReader(...args),
}));

import { getUsdaFoodDetail, searchUsdaFoods } from '../usdaClient';
import { buildUsdaSnapshot } from '../usdaSnapshotBuilder';
import { __resetUsdaSnapshotCacheForTests } from '../usdaSnapshotStore';

const originalFetch = global.fetch;

describe('searchUsdaFoods (live API fallback — no snapshot configured)', () => {
  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('requests Branded, Foundation, and SR Legacy data types (widened 2026-07-22)', async () => {
    const fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ foods: [{ fdcId: 123, description: 'Test Food', dataType: 'Branded' }] }),
    });
    global.fetch = fetchMock as unknown as typeof fetch;

    const results = await searchUsdaFoods('chicken', 'test-key');

    expect(results).toEqual([{ fdcId: 123, description: 'Test Food' }]);
    const [url, options] = fetchMock.mock.calls[0];
    expect(String(url)).toContain('/foods/search');
    expect(String(url)).toContain('api_key=test-key');
    const body = JSON.parse((options as RequestInit).body as string);
    expect(body.dataType).toEqual(['Branded', 'Foundation', 'SR Legacy']);
    expect(body.query).toBe('chicken');
  });

  it('appends "(Generic)" to non-Branded results, distinguishing them from brand-name products', async () => {
    const fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        foods: [
          { fdcId: 1, description: 'Milk, whole, 3.25% milkfat', dataType: 'Foundation' },
          { fdcId: 2, description: 'Cookies, chocolate chip, homemade', dataType: 'SR Legacy' },
          { fdcId: 3, description: 'Chocolate Chip Cookies', brandOwner: 'Nabisco', dataType: 'Branded' },
        ],
      }),
    });
    global.fetch = fetchMock as unknown as typeof fetch;

    const results = await searchUsdaFoods('cookies', 'test-key');

    expect(results).toEqual([
      { fdcId: 1, description: 'Milk, whole, 3.25% milkfat (Generic)' },
      { fdcId: 2, description: 'Cookies, chocolate chip, homemade (Generic)' },
      { fdcId: 3, description: 'Chocolate Chip Cookies — Nabisco' }, // Branded -> no suffix
    ]);
  });

  it('appends the brand to disambiguate results that share an identical generic description', async () => {
    const fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        foods: [
          { fdcId: 1, description: 'CHICKEN NUGGETS', brandOwner: "Trader Joe's", dataType: 'Branded' },
          { fdcId: 2, description: 'CHICKEN NUGGETS', brandOwner: 'Tyson Foods, Inc.', dataType: 'Branded' },
          { fdcId: 3, description: 'CHICKEN NUGGETS', brandName: 'Kirkland Signature', dataType: 'Branded' }, // no brandOwner
          { fdcId: 4, description: 'CHICKEN NUGGETS', dataType: 'Branded' }, // neither — left as-is
        ],
      }),
    });
    global.fetch = fetchMock as unknown as typeof fetch;

    const results = await searchUsdaFoods('chicken nuggets', 'test-key');

    expect(results).toEqual([
      { fdcId: 1, description: "CHICKEN NUGGETS — Trader Joe's" },
      { fdcId: 2, description: 'CHICKEN NUGGETS — Tyson Foods, Inc.' },
      { fdcId: 3, description: 'CHICKEN NUGGETS — Kirkland Signature' },
      { fdcId: 4, description: 'CHICKEN NUGGETS' },
    ]);
    // Real duplicates gone: every entry with a known brand is now unique text.
    expect(new Set(results.map((r) => r.description)).size).toBe(results.length);
  });

  it('does not double-append a brand already present in the description', async () => {
    const fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        foods: [{ fdcId: 1, description: "Trader Joe's Chicken Nuggets", brandOwner: "Trader Joe's", dataType: 'Branded' }],
      }),
    });
    global.fetch = fetchMock as unknown as typeof fetch;

    const results = await searchUsdaFoods('chicken nuggets', 'test-key');

    expect(results).toEqual([{ fdcId: 1, description: "Trader Joe's Chicken Nuggets" }]);
  });

  it('throws when the USDA API responds with a non-OK status', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 500,
      statusText: 'Internal Server Error',
    }) as unknown as typeof fetch;

    await expect(searchUsdaFoods('chicken', 'test-key')).rejects.toThrow('USDA FDC search failed');
  });
});

describe('getUsdaFoodDetail (live API fallback — no snapshot configured)', () => {
  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  function nutrient(number: string, amount: number) {
    return { nutrient: { number }, amount };
  }

  it('maps USDA nutrient numbers onto our NutrientProfile shape', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        fdcId: 456,
        description: 'Branded Snack Bar',
        dataType: 'Branded',
        ingredients: 'Oats, honey, Red 40, sodium benzoate',
        foodNutrients: [
          nutrient('208', 200), // calories
          nutrient('203', 5), // protein
          nutrient('204', 8), // fat
          nutrient('205', 30), // carbs
          nutrient('291', 4), // fiber
          nutrient('539', 12), // added sugar
          nutrient('301', 100), // calcium
          nutrient('303', 2), // iron
          nutrient('307', 150), // sodium
          nutrient('306', 200), // potassium
          nutrient('305', 90), // phosphorus
          nutrient('606', 1), // saturated fat
          nutrient('605', 0), // trans fat
          nutrient('328', 1), // vitamin D
          // omega-3 constituents
          nutrient('851', 0.1),
          nutrient('629', 0.05),
          nutrient('631', 0.05),
          nutrient('621', 0.1),
        ],
      }),
    }) as unknown as typeof fetch;

    const food = await getUsdaFoodDetail(456, 'test-key');

    expect(food).not.toBeNull();
    expect(food?.profile).toMatchObject({
      calories: 200,
      proteinG: 5,
      fatG: 8,
      carbsG: 30,
      fiberG: 4,
      addedSugarG: 12,
      calciumMg: 100,
      ironMg: 2,
      sodiumMg: 150,
      potassiumMg: 200,
      phosphorusMg: 90,
      saturatedFatG: 1,
      transFatG: 0,
      vitaminDMcg: 1,
      containsArtificialDyes: true,
      containsArtificialPreservatives: true,
      containsAlcohol: false,
    });
    expect(food?.profile.omega3G).toBeCloseTo(0.3);
  });

  it('defaults a missing nutrient to 0 rather than throwing', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        fdcId: 789,
        description: 'Sparse Branded Food',
        dataType: 'Branded',
        foodNutrients: [nutrient('208', 50)],
      }),
    }) as unknown as typeof fetch;

    const food = await getUsdaFoodDetail(789, 'test-key');

    expect(food?.profile.calories).toBe(50);
    expect(food?.profile.addedSugarG).toBe(0);
    expect(food?.profile.omega3G).toBe(0);
  });

  it('returns null on a 404 (no fabricated result)', async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: false, status: 404 }) as unknown as typeof fetch;

    const food = await getUsdaFoodDetail(999999, 'test-key');

    expect(food).toBeNull();
  });

  it('throws on a non-404 error status', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 503,
      statusText: 'Service Unavailable',
    }) as unknown as typeof fetch;

    await expect(getUsdaFoodDetail(1, 'test-key')).rejects.toThrow('USDA FDC food detail failed');
  });
});

describe('searchUsdaFoods / getUsdaFoodDetail (Phase 13: EFS snapshot-reader Lambda configured)', () => {
  afterEach(() => {
    delete process.env.USDA_SNAPSHOT_READER_FUNCTION_NAME;
    mockInvokeUsdaSnapshotReader.mockReset();
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('invokes the reader Lambda and returns its result without touching the live API', async () => {
    process.env.USDA_SNAPSHOT_READER_FUNCTION_NAME = 'diet-app-usda-snapshot-reader';
    mockInvokeUsdaSnapshotReader.mockResolvedValueOnce([{ fdcId: 1, description: 'Milk, whole (Generic)' }]);
    const fetchSpy = jest.fn();
    global.fetch = fetchSpy as unknown as typeof fetch;

    const results = await searchUsdaFoods('milk', 'unused-key');

    expect(results).toEqual([{ fdcId: 1, description: 'Milk, whole (Generic)' }]);
    expect(mockInvokeUsdaSnapshotReader).toHaveBeenCalledWith('diet-app-usda-snapshot-reader', {
      operation: 'search',
      query: 'milk',
    });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('invokes the reader Lambda for food detail with a "detail" operation', async () => {
    process.env.USDA_SNAPSHOT_READER_FUNCTION_NAME = 'diet-app-usda-snapshot-reader';
    mockInvokeUsdaSnapshotReader.mockResolvedValueOnce({ fdcId: 42, description: 'Test', profile: {} });

    const food = await getUsdaFoodDetail(42, 'unused-key');

    expect(food).toEqual({ fdcId: 42, description: 'Test', profile: {} });
    expect(mockInvokeUsdaSnapshotReader).toHaveBeenCalledWith('diet-app-usda-snapshot-reader', {
      operation: 'detail',
      fdcId: 42,
    });
  });

  it('falls back to the live API when the reader Lambda invocation fails', async () => {
    process.env.USDA_SNAPSHOT_READER_FUNCTION_NAME = 'diet-app-usda-snapshot-reader';
    mockInvokeUsdaSnapshotReader.mockRejectedValueOnce(new Error('cold-start timeout'));
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ foods: [{ fdcId: 1, description: 'Live Result', dataType: 'Branded' }] }),
    }) as unknown as typeof fetch;

    const results = await searchUsdaFoods('milk', 'test-key');

    expect(results).toEqual([{ fdcId: 1, description: 'Live Result' }]);
  });
});

describe('searchUsdaFoods / getUsdaFoodDetail (local snapshot configured)', () => {
  const FIXTURE_DIR = path.join(__dirname, 'fixtures', 'usda-branded-sample');
  const FOUNDATION_DIR = path.join(__dirname, 'fixtures', 'usda-foundation-sample');
  const SR_LEGACY_DIR = path.join(__dirname, 'fixtures', 'usda-sr-legacy-sample');
  let workDir: string;

  beforeAll(async () => {
    workDir = mkdtempSync(path.join(tmpdir(), 'usda-client-snapshot-test-'));
    const snapshotPath = path.join(workDir, 'snapshot.sqlite');
    await buildUsdaSnapshot(
      [
        { dataDir: FIXTURE_DIR, dataType: 'branded_food' },
        { dataDir: FOUNDATION_DIR, dataType: 'foundation_food' },
        { dataDir: SR_LEGACY_DIR, dataType: 'sr_legacy_food' },
      ],
      snapshotPath,
    );
    process.env.USDA_SNAPSHOT_LOCAL_PATH = snapshotPath;
    // Earlier describe blocks in this file already called getUsdaSnapshotDb()
    // with no env var set, caching a resolved `null` at module scope — clear
    // that so it re-resolves now that USDA_SNAPSHOT_LOCAL_PATH is set.
    __resetUsdaSnapshotCacheForTests();
  });

  afterAll(() => {
    delete process.env.USDA_SNAPSHOT_LOCAL_PATH;
    __resetUsdaSnapshotCacheForTests();
    rmSync(workDir, { recursive: true, force: true });
  });

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('answers search from the snapshot without ever calling fetch, brand-disambiguated', async () => {
    const fetchSpy = jest.fn();
    global.fetch = fetchSpy as unknown as typeof fetch;

    const results = await searchUsdaFoods('Cheddar Crackers', 'unused-key');

    // Brand appended from branded_food.csv's brand_owner (see
    // usdaSnapshotBuilder.test.ts) — same disambiguation the live path
    // applies, now proven end-to-end through the snapshot too.
    expect(results).toEqual([{ fdcId: 1111111, description: 'Cheddar Cheese Crackers — Acme Snacks' }]);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('returns no results for a query that matches nothing, without throwing', async () => {
    const results = await searchUsdaFoods('nonexistent food xyz', 'unused-key');
    expect(results).toEqual([]);
  });

  it('tolerates FTS5-special characters in the query instead of throwing a syntax error', async () => {
    await expect(searchUsdaFoods('mac & cheese "quoted"', 'unused-key')).resolves.toEqual([]);
  });

  it('answers food detail from the snapshot, deriving ingredient flags from stored ingredients text', async () => {
    const fetchSpy = jest.fn();
    global.fetch = fetchSpy as unknown as typeof fetch;

    const food = await getUsdaFoodDetail(1111111, 'unused-key');

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(food?.description).toBe('Cheddar Cheese Crackers — Acme Snacks');
    expect(food?.profile).toMatchObject({
      calories: 150,
      proteinG: 3,
      fatG: 7,
      sodiumMg: 200,
      biotinMcg: 0,
      containsArtificialDyes: true, // "Red 40" in the fixture's ingredients text
      containsAlcohol: false,
    });
    expect(food?.profile.omega3G).toBeCloseTo(0.15);
  });

  it('defaults unreported nutrients to 0 from the snapshot, same as the live path', async () => {
    const food = await getUsdaFoodDetail(2222222, 'unused-key');
    expect(food?.profile.proteinG).toBe(0);
    expect(food?.profile.omega3G).toBe(0);
  });

  it('returns null for an fdcId not present in the snapshot', async () => {
    const food = await getUsdaFoodDetail(999999999, 'unused-key');
    expect(food).toBeNull();
  });

  it('appends "(Generic)" to Foundation/SR Legacy snapshot results, with no brand to combine', async () => {
    const milk = await searchUsdaFoods('Milk whole', 'unused-key');
    expect(milk).toEqual([{ fdcId: 4444444, description: 'Milk, whole, 3.25% milkfat (Generic)' }]);

    const cookies = await searchUsdaFoods('Cookies chocolate chip', 'unused-key');
    expect(cookies).toEqual([{ fdcId: 5555555, description: 'Cookies, chocolate chip, homemade (Generic)' }]);
  });

  it('answers food detail for a Foundation Foods entry, ingredient flags all-false (no ingredients text exists for this data type)', async () => {
    const milk = await getUsdaFoodDetail(4444444, 'unused-key');

    expect(milk?.description).toBe('Milk, whole, 3.25% milkfat (Generic)');
    expect(milk?.profile).toMatchObject({
      calories: 61,
      proteinG: 3.2,
      calciumMg: 113,
      containsArtificialDyes: false,
      containsArtificialPreservatives: false,
      containsAlcohol: false,
    });
  });
});
