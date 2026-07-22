import {
  buildNutrientProfileFromMyPlate,
  inferDietaryPatternsAndAllergens,
  inferMealType,
  inferTimeBandAndEquipment,
  mapMyPlateRecipeToRecipe,
  parseIngredientLine,
} from '../myPlateIngestion';

describe('parseIngredientLine', () => {
  it('parses a simple "quantity unit name" line', () => {
    expect(parseIngredientLine('1 tablespoon vegetable oil')).toEqual({
      name: 'vegetable oil',
      quantity: 1,
      unit: 'tbsp',
      category: 'condiments_spices',
    });
  });

  it('drops a parenthetical weight/note descriptor', () => {
    // Category lands on 'protein' (the keyword scan checks protein terms
    // before pantry ones, and "chicken" appears in the name) rather than
    // the arguably-more-intuitive 'pantry' (a canned soup) — an accepted
    // limitation of first-match keyword categorization, not a bug.
    expect(parseIngredientLine('1 can (10.75 ounces) reduced-sodium cream of chicken soup')).toEqual({
      name: 'reduced-sodium cream of chicken soup',
      quantity: 1,
      unit: 'can',
      category: 'protein',
    });
  });

  it('treats a count-noun with no recognized unit word as unit "whole"', () => {
    const result = parseIngredientLine('2 boneless, skinless chicken breasts');
    expect(result.quantity).toBe(2);
    expect(result.unit).toBe('whole');
    expect(result.name).toBe('boneless, skinless chicken breasts');
    expect(result.category).toBe('protein');
  });

  it('parses a simple fraction quantity', () => {
    expect(parseIngredientLine('1/2 cup water')).toEqual({
      name: 'water',
      quantity: 0.5,
      unit: 'cup',
      category: 'other',
    });
  });

  it('parses a mixed-number quantity', () => {
    const result = parseIngredientLine('1 1/2 cups shredded cheese');
    expect(result.quantity).toBe(1.5);
    expect(result.unit).toBe('cup');
    expect(result.category).toBe('dairy');
  });

  it('falls back to quantity 1 / unit "item" for a line with no leading quantity, keeping the full text', () => {
    // Category lands on 'produce' (the bare word "pepper" is in the
    // produce keyword list, for bell peppers) rather than the
    // arguably-more-intuitive 'condiments_spices' — same accepted
    // first-match-keyword limitation as the canned-soup case above.
    expect(parseIngredientLine('Salt and pepper to taste')).toEqual({
      name: 'salt and pepper to taste',
      quantity: 1,
      unit: 'item',
      category: 'produce',
    });
  });
});

describe('buildNutrientProfileFromMyPlate', () => {
  it('maps every mapped nutrient key and sums the three omega-3 keys, defaulting everything else to 0', () => {
    const profile = buildNutrientProfileFromMyPlate([
      { key: 'total_calories', amount: 148.66 },
      { key: 'total_fat', amount: 6.09 },
      { key: 'saturated_fat', amount: 1.2 },
      { key: 'sodium', amount: 289.25 },
      { key: 'potassium', amount: 368 },
      { key: 'omega_3_epa', amount: 0.1 },
      { key: 'omega_3_dha', amount: 0.05 },
      { key: 'a_linoleic_acid', amount: 0.05 },
      // Unmapped keys (present in real MyPlate data, no NutrientProfile field) —
      // must not throw or leak into the result.
      { key: 'cholesterol', amount: 49.48 },
      { key: 'choline', amount: 42 },
    ]);

    expect(profile.calories).toBe(148.66);
    expect(profile.fatG).toBe(6.09);
    expect(profile.saturatedFatG).toBe(1.2);
    expect(profile.sodiumMg).toBe(289.25);
    expect(profile.potassiumMg).toBe(368);
    expect(profile.omega3G).toBeCloseTo(0.2);
    expect(profile.transFatG).toBe(0);
    expect(profile.biotinMcg).toBe(0);
    expect(profile.vitaminKMcg).toBe(0); // not present in this input at all
  });
});

describe('inferMealType', () => {
  it('detects breakfast from a title keyword regardless of category', () => {
    expect(inferMealType('Main dish', 'Blueberry Pancakes')).toBe('breakfast');
  });

  it('maps "Salad"/"Soup"/"Side dish" categories to lunch', () => {
    expect(inferMealType('Salad', 'Fruit Salad')).toBe('lunch');
    expect(inferMealType('Soup', '3-Can Chili')).toBe('lunch');
  });

  it('maps "Snack"/"Appetizer"/"Beverage" categories to snack', () => {
    expect(inferMealType('Snack', 'Trail Mix')).toBe('snack');
    expect(inferMealType('Beverage', 'Fruit Smoothie')).toBe('snack');
  });

  it('defaults an unrecognized/absent category to dinner', () => {
    expect(inferMealType('Main dish', 'Chicken and Dumplings')).toBe('dinner');
    expect(inferMealType(null, 'Zucchini Bread')).toBe('dinner');
  });
});

describe('inferDietaryPatternsAndAllergens', () => {
  function ingredient(name: string) {
    return { name, quantity: 1, unit: 'whole' as const, category: 'other' as const };
  }

  it('marks an all-plant recipe as vegan-through-omnivore compatible with no allergens', () => {
    const { dietaryPatterns, allergens } = inferDietaryPatternsAndAllergens(
      [ingredient('broccoli'), ingredient('olive oil'), ingredient('garlic')],
      10,
    );
    expect(dietaryPatterns).toEqual(expect.arrayContaining(['vegan', 'vegetarian', 'pescatarian', 'flexitarian', 'omnivore']));
    expect(allergens).toEqual([]);
  });

  it('marks a dairy/egg (no meat/fish) recipe as vegetarian but not vegan, flags milk/egg allergens', () => {
    const { dietaryPatterns, allergens } = inferDietaryPatternsAndAllergens(
      [ingredient('egg'), ingredient('cheese'), ingredient('spinach')],
      5,
    );
    expect(dietaryPatterns).toEqual(expect.arrayContaining(['vegetarian', 'pescatarian', 'flexitarian', 'omnivore']));
    expect(dietaryPatterns).not.toContain('vegan');
    expect(allergens).toEqual(expect.arrayContaining(['milk', 'lactose_intolerance', 'egg']));
  });

  it('marks a fish recipe as pescatarian but not vegetarian, flags the fish allergen', () => {
    const { dietaryPatterns, allergens } = inferDietaryPatternsAndAllergens([ingredient('salmon fillet')], 0);
    expect(dietaryPatterns).toContain('pescatarian');
    expect(dietaryPatterns).not.toContain('vegetarian');
    expect(allergens).toContain('fish');
  });

  it('marks a meat recipe as only flexitarian/omnivore-compatible', () => {
    const { dietaryPatterns } = inferDietaryPatternsAndAllergens([ingredient('ground beef')], 0);
    expect(dietaryPatterns).toEqual(expect.arrayContaining(['flexitarian', 'omnivore']));
    expect(dietaryPatterns).not.toContain('vegetarian');
    expect(dietaryPatterns).not.toContain('pescatarian');
    expect(dietaryPatterns).not.toContain('vegan');
  });

  it('flags peanut/tree-nut/soy/wheat/sesame allergens by keyword', () => {
    const { allergens } = inferDietaryPatternsAndAllergens(
      [ingredient('peanut butter'), ingredient('almond'), ingredient('soy sauce'), ingredient('wheat flour'), ingredient('tahini')],
      0,
    );
    expect(allergens).toEqual(
      expect.arrayContaining(['peanuts', 'tree_nuts', 'soybeans', 'wheat', 'gluten_sensitivity', 'sesame']),
    );
  });

  it('marks a low-carb recipe as keto-compatible', () => {
    const { dietaryPatterns } = inferDietaryPatternsAndAllergens([ingredient('chicken breast')], 5);
    expect(dietaryPatterns).toContain('keto');
  });

  it('does not mark a high-carb recipe as keto-compatible', () => {
    const { dietaryPatterns } = inferDietaryPatternsAndAllergens([ingredient('pasta')], 60);
    expect(dietaryPatterns).not.toContain('keto');
  });
});

describe('inferTimeBandAndEquipment', () => {
  it('detects oven and stovetop equipment from instruction verbs', () => {
    const { equipment } = inferTimeBandAndEquipment([
      'Preheat the oven to 375F.',
      'Heat oil in a skillet.',
      'Bake for 20 minutes.',
    ]);
    expect(equipment).toEqual(expect.arrayContaining(['oven', 'stovetop']));
  });

  it('defaults to no_cook when no equipment keyword matches', () => {
    const { equipment } = inferTimeBandAndEquipment(['Toss the salad ingredients together.']);
    expect(equipment).toEqual(['no_cook']);
  });

  it('buckets time band by instruction step count', () => {
    expect(inferTimeBandAndEquipment(['a', 'b']).timeBand).toBe('under_15');
    expect(inferTimeBandAndEquipment(['a', 'b', 'c', 'd', 'e', 'f']).timeBand).toBe('15_to_30');
    expect(inferTimeBandAndEquipment(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i']).timeBand).toBe('30_to_60');
    expect(inferTimeBandAndEquipment(Array(12).fill('step')).timeBand).toBe('over_60');
  });
});

describe('mapMyPlateRecipeToRecipe', () => {
  // Real sampled data from https://myplate.food/recipes/2-step-chicken,
  // captured while scoping this ingestion.
  it('maps a full real sample end to end', () => {
    const recipe = mapMyPlateRecipeToRecipe({
      slug: '2-step-chicken',
      name: '2-Step Chicken',
      description: 'The ultimate in simplicity, this recipe calls for chicken and cream of chicken soup.',
      yieldText: '4 Servings',
      recipeCategory: 'Main dish',
      instructions: [
        'Wash hands with soap and water.',
        'Heat oil in a skillet at a medium-high setting.',
        'Add chicken and cook for ten minutes.',
        'Remove chicken from pan and set aside.',
        'Stir the soup and water together in the skillet and heat it to a boil.',
        'Return the chicken to the skillet.',
        'Reduce the heat to low and simmer for an additional 10 minutes.',
      ],
      ingredients: [
        { text: '1 tablespoon vegetable oil', note: 'or cooking oil of choice' },
        { text: '2 boneless, skinless chicken breasts', note: null },
        { text: '1 can (10.75 ounces) reduced-sodium cream of chicken soup', note: null },
        { text: '1/2 cup water', note: null },
      ],
      nutrition: [
        { key: 'total_calories', amount: 148.66 },
        { key: 'total_fat', amount: 6.09 },
        { key: 'saturated_fat', amount: 1.2 },
        { key: 'sodium', amount: 289.25 },
        { key: 'potassium', amount: 368 },
        { key: 'protein', amount: 15.21 },
        { key: 'carbohydrates', amount: 7.08 },
      ],
    });

    expect(recipe.id).toBe('2-step-chicken');
    expect(recipe.name).toBe('2-Step Chicken');
    expect(recipe.servings).toBe(4);
    expect(recipe.ingredients).toHaveLength(4);
    expect(recipe.instructions).toHaveLength(7);
    expect(recipe.profile.calories).toBe(148.66);
    expect(recipe.profile.sodiumMg).toBe(289.25);
    expect(recipe.mealType).toBe('dinner');
    expect(recipe.dietaryPatterns).toContain('omnivore');
    // "cream of chicken soup" trips the dairy keyword ('cream') even
    // though canned condensed soup isn't necessarily a milk allergen risk
    // in the FDA-label sense — an accepted over-flagging false positive
    // (see myPlateIngestion.ts's allergen-keyword doc comment: erring
    // toward over- rather than under-flagging is the accepted tradeoff).
    expect(recipe.allergens).toEqual(expect.arrayContaining(['milk', 'lactose_intolerance']));
    expect(recipe.timeBand).toBe('15_to_30');
    expect(recipe.equipment).toEqual(expect.arrayContaining(['stovetop']));
  });
});
