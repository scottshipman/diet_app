import { Model } from '@nozbe/watermelondb';
import { text, date } from '@nozbe/watermelondb/decorators';

/** Cached RecipeProvider result (Phase 4 seed data, later real ingestion). */
export default class RecipeCacheEntry extends Model {
  static table = 'recipes_cache';

  @text('external_id') externalId: string;
  @text('name') name: string;
  @text('data_json') dataJson: string;
  @date('cached_at') cachedAt: Date;
}
