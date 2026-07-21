import { Model } from '@nozbe/watermelondb';
import { text, readonly, date } from '@nozbe/watermelondb/decorators';

/** A favorited/saved recipe (Phase 11) — a toggle, not a rated/annotated save. */
export default class FavoriteRecipe extends Model {
  static table = 'favorite_recipes';

  @text('recipe_id') recipeId: string;
  @readonly @date('created_at') createdAt: Date;
}
