import { Model } from '@nozbe/watermelondb';
import { text, readonly, date } from '@nozbe/watermelondb/decorators';

/** One filled weekly-planner grid cell (Phase 11). */
export default class PlannedMeal extends Model {
  static table = 'planned_meals';

  @text('planned_date') plannedDate: string;
  @text('meal_slot') mealSlot: string;
  @text('recipe_id') recipeId: string;
  @readonly @date('created_at') createdAt: Date;
  @readonly @date('updated_at') updatedAt: Date;
}
