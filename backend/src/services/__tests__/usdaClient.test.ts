import { getUsdaFoodDetail, searchUsdaFoods } from '../usdaClient';

const originalFetch = global.fetch;

describe('searchUsdaFoods', () => {
  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('restricts the search request to Branded Foods only', async () => {
    const fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ foods: [{ fdcId: 123, description: 'Test Food' }] }),
    });
    global.fetch = fetchMock as unknown as typeof fetch;

    const results = await searchUsdaFoods('chicken', 'test-key');

    expect(results).toEqual([{ fdcId: 123, description: 'Test Food' }]);
    const [url, options] = fetchMock.mock.calls[0];
    expect(String(url)).toContain('/foods/search');
    expect(String(url)).toContain('api_key=test-key');
    const body = JSON.parse((options as RequestInit).body as string);
    expect(body.dataType).toEqual(['Branded']);
    expect(body.query).toBe('chicken');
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

describe('getUsdaFoodDetail', () => {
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
