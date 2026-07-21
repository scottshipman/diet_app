import { createDatabase } from '../database';
import { getFavoriteRecipeIds, setRecipeFavorited } from '../favoriteRecipes';

describe('favorite_recipes data layer', () => {
  it('returns an empty set when nothing is favorited', async () => {
    const database = createDatabase();
    expect(await getFavoriteRecipeIds(database)).toEqual(new Set());
  });

  it('favorites a recipe and reads it back', async () => {
    const database = createDatabase();

    await setRecipeFavorited(database, 'turkey-chili', true);

    expect(await getFavoriteRecipeIds(database)).toEqual(new Set(['turkey-chili']));
  });

  it('favoriting an already-favorited recipe is a no-op, not a duplicate row', async () => {
    const database = createDatabase();

    await setRecipeFavorited(database, 'turkey-chili', true);
    await setRecipeFavorited(database, 'turkey-chili', true);

    expect(await getFavoriteRecipeIds(database)).toEqual(new Set(['turkey-chili']));
  });

  it('unfavorites a recipe', async () => {
    const database = createDatabase();

    await setRecipeFavorited(database, 'turkey-chili', true);
    await setRecipeFavorited(database, 'turkey-chili', false);

    expect(await getFavoriteRecipeIds(database)).toEqual(new Set());
  });

  it('unfavoriting a recipe that was never favorited is a no-op, not an error', async () => {
    const database = createDatabase();

    await expect(setRecipeFavorited(database, 'never-favorited', false)).resolves.toBeUndefined();
    expect(await getFavoriteRecipeIds(database)).toEqual(new Set());
  });

  it('tracks multiple favorited recipes independently', async () => {
    const database = createDatabase();

    await setRecipeFavorited(database, 'turkey-chili', true);
    await setRecipeFavorited(database, 'grilled-salmon-quinoa-bowl', true);
    await setRecipeFavorited(database, 'turkey-chili', false);

    expect(await getFavoriteRecipeIds(database)).toEqual(new Set(['grilled-salmon-quinoa-bowl']));
  });
});
