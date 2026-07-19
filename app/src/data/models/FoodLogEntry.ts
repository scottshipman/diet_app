import { Model } from '@nozbe/watermelondb';
import { field, text, date, readonly } from '@nozbe/watermelondb/decorators';

/** One tracker entry — manual or logged from a planned/recipe meal (Phase 5). */
export default class FoodLogEntry extends Model {
  static table = 'food_log';

  @date('logged_at') loggedAt: Date;
  @text('meal_slot') mealSlot: string;
  @text('source') source: string;
  @text('recipe_id') recipeId?: string;
  @text('food_description') foodDescription?: string;
  @field('portion_scale') portionScale: number;
  @text('nutrient_snapshot_json') nutrientSnapshotJson: string;
  @readonly @date('created_at') createdAt: Date;
  @readonly @date('updated_at') updatedAt: Date;
}
