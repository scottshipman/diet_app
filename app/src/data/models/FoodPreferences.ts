import { Model } from '@nozbe/watermelondb';
import { text, json, date, readonly } from '@nozbe/watermelondb/decorators';

const sanitizeStringArray = (raw: unknown): string[] => (Array.isArray(raw) ? raw : []);

/** Singleton row (Phase 2, schema v3) — at most one, per user. Every
 * field is optional; the row may not exist at all if the step was
 * skipped entirely. */
export default class FoodPreferences extends Model {
  static table = 'food_preferences';

  @text('dietary_pattern') dietaryPattern?: string;
  @json('allergies_json', sanitizeStringArray) allergies: string[];
  @json('disliked_ingredients_json', sanitizeStringArray) dislikedIngredients: string[];
  @text('cooking_time_preference') cookingTimePreference?: string;
  @json('equipment_json', sanitizeStringArray) equipment: string[];
  @readonly @date('created_at') createdAt: Date;
  @readonly @date('updated_at') updatedAt: Date;
}
