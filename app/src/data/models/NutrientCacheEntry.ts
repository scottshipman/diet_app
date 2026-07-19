import { Model } from '@nozbe/watermelondb';
import { text, date } from '@nozbe/watermelondb/decorators';

/** Cached NutrientDataProvider result (Phase 3 mock, later real USDA FDC lookups). */
export default class NutrientCacheEntry extends Model {
  static table = 'nutrient_cache';

  @text('fdc_id') fdcId: string;
  @text('description') description: string;
  @text('data_json') dataJson: string;
  @date('cached_at') cachedAt: Date;
}
