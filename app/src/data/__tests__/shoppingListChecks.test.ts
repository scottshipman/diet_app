import { createDatabase } from '../database';
import { clearAllChecks, getCheckedItemKeys, setItemChecked } from '../shoppingListChecks';

describe('shopping_list_checks data layer', () => {
  it('returns an empty set when nothing is checked', async () => {
    const database = createDatabase();
    expect(await getCheckedItemKeys(database)).toEqual(new Set());
  });

  it('checks an item and reads it back', async () => {
    const database = createDatabase();

    await setItemChecked(database, 'eggs|whole', true);

    expect(await getCheckedItemKeys(database)).toEqual(new Set(['eggs|whole']));
  });

  it('checking an already-checked item is a no-op, not a duplicate row', async () => {
    const database = createDatabase();

    await setItemChecked(database, 'eggs|whole', true);
    await setItemChecked(database, 'eggs|whole', true);

    expect(await getCheckedItemKeys(database)).toEqual(new Set(['eggs|whole']));
  });

  it('unchecks an item', async () => {
    const database = createDatabase();

    await setItemChecked(database, 'eggs|whole', true);
    await setItemChecked(database, 'eggs|whole', false);

    expect(await getCheckedItemKeys(database)).toEqual(new Set());
  });

  it('unchecking an item that was never checked is a no-op, not an error', async () => {
    const database = createDatabase();

    await expect(setItemChecked(database, 'never-checked|whole', false)).resolves.toBeUndefined();
    expect(await getCheckedItemKeys(database)).toEqual(new Set());
  });

  it('tracks multiple checked items independently', async () => {
    const database = createDatabase();

    await setItemChecked(database, 'eggs|whole', true);
    await setItemChecked(database, 'milk|cup', true);
    await setItemChecked(database, 'eggs|whole', false);

    expect(await getCheckedItemKeys(database)).toEqual(new Set(['milk|cup']));
  });

  it('clears every checked item', async () => {
    const database = createDatabase();

    await setItemChecked(database, 'eggs|whole', true);
    await setItemChecked(database, 'milk|cup', true);

    await clearAllChecks(database);

    expect(await getCheckedItemKeys(database)).toEqual(new Set());
  });

  it('clearing when nothing is checked is a no-op, not an error', async () => {
    const database = createDatabase();

    await expect(clearAllChecks(database)).resolves.toBeUndefined();
    expect(await getCheckedItemKeys(database)).toEqual(new Set());
  });
});
