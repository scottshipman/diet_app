import { Model } from '@nozbe/watermelondb';
import { text, readonly, date } from '@nozbe/watermelondb/decorators';

/** A checked shopping-list line item (Phase 12) — presence = checked, same convention as FavoriteRecipe. */
export default class ShoppingListCheck extends Model {
  static table = 'shopping_list_checks';

  @text('item_key') itemKey: string;
  @readonly @date('created_at') createdAt: Date;
}
