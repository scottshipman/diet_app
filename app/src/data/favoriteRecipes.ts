import { Q } from '@nozbe/watermelondb';
import type { Database } from '@nozbe/watermelondb';

import type FavoriteRecipe from './models/FavoriteRecipe';

/** The full set of currently-favorited recipe ids. */
export async function getFavoriteRecipeIds(database: Database): Promise<Set<string>> {
  const rows = await database.get<FavoriteRecipe>('favorite_recipes').query().fetch();
  return new Set(rows.map((row) => row.recipeId));
}

/**
 * Sets a single recipe's favorited state — idempotent in both directions
 * (favoriting an already-favorited recipe, or unfavoriting one that was
 * never favorited, is a no-op rather than an error).
 */
export async function setRecipeFavorited(database: Database, recipeId: string, favorited: boolean): Promise<void> {
  await database.write(async () => {
    const existing = await database
      .get<FavoriteRecipe>('favorite_recipes')
      .query(Q.where('recipe_id', recipeId))
      .fetch();

    if (favorited) {
      if (existing.length === 0) {
        await database.get<FavoriteRecipe>('favorite_recipes').create((row) => {
          row.recipeId = recipeId;
        });
      }
      return;
    }

    for (const row of existing) {
      await row.destroyPermanently();
    }
  });
}
