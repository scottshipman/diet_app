import { Q } from '@nozbe/watermelondb';
import type { Database } from '@nozbe/watermelondb';

import type ShoppingListCheck from './models/ShoppingListCheck';

/** The full set of currently-checked shopping-list item keys (see engine/shoppingList.ts's shoppingListItemKey). */
export async function getCheckedItemKeys(database: Database): Promise<Set<string>> {
  const rows = await database.get<ShoppingListCheck>('shopping_list_checks').query().fetch();
  return new Set(rows.map((row) => row.itemKey));
}

/**
 * Sets a single item's checked state — idempotent in both directions
 * (checking an already-checked item, or unchecking one that was never
 * checked, is a no-op rather than an error), same convention as
 * favoriteRecipes.ts's setRecipeFavorited.
 */
export async function setItemChecked(database: Database, itemKey: string, checked: boolean): Promise<void> {
  await database.write(async () => {
    const existing = await database
      .get<ShoppingListCheck>('shopping_list_checks')
      .query(Q.where('item_key', itemKey))
      .fetch();

    if (checked) {
      if (existing.length === 0) {
        await database.get<ShoppingListCheck>('shopping_list_checks').create((row) => {
          row.itemKey = itemKey;
        });
      }
      return;
    }

    for (const row of existing) {
      await row.destroyPermanently();
    }
  });
}

/** The Shopping List screen's "Clear checked items" action — wipes every checked row, never called automatically. */
export async function clearAllChecks(database: Database): Promise<void> {
  await database.write(async () => {
    const rows = await database.get<ShoppingListCheck>('shopping_list_checks').query().fetch();
    for (const row of rows) {
      await row.destroyPermanently();
    }
  });
}
