import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { database } from '../../../data';
import { getPlannedMealsForDates, getPlannerWeekDates } from '../../../data/plannedMeals';
import { clearAllChecks, getCheckedItemKeys, setItemChecked } from '../../../data/shoppingListChecks';
import { buildShoppingList, formatIngredientQuantity, GROCERY_CATEGORY_LABEL } from '../../../engine/shoppingList';
import type { ShoppingListGroup, ShoppingListItem } from '../../../engine/shoppingList';
import { SeedRecipeProvider } from '../../../providers/mock/SeedRecipeProvider';
import { ALL_RECIPES } from '../../../providers/mock/allRecipes';
import type { Recipe } from '../../../providers/RecipeProvider';
import ShoppingListCheckbox from '../components/ShoppingListCheckbox';

const recipeProvider = new SeedRecipeProvider(ALL_RECIPES);

/**
 * The design guide's §1.2 "Generate shopping list" action (Phase 12) — a
 * consolidated, de-duplicated ingredient list for the visible (rolling)
 * week's filled planner slots, grouped by grocery category with
 * checkboxes. A regular pushed screen, not a modal, unlike the other
 * root-level planner screens — checking items off while actually shopping
 * is a longer-dwell interaction, not a quick accept/dismiss flow.
 *
 * Checked state persists locally (`data/shoppingListChecks.ts`) and is
 * cleared only via the explicit "Clear checked items" button below — never
 * automatically on regenerate/refocus, per the owner's decision, since the
 * rolling week shifts daily and silent clearing mid-shopping-trip would be
 * surprising.
 */
export default function ShoppingListScreen() {
  const [groups, setGroups] = useState<ShoppingListGroup[]>([]);
  const [checkedKeys, setCheckedKeys] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const weekDates = getPlannerWeekDates();
    const [entries, checked] = await Promise.all([
      getPlannedMealsForDates(database, weekDates),
      getCheckedItemKeys(database),
    ]);

    const uniqueRecipeIds = [...new Set(entries.map((entry) => entry.recipeId))];
    const recipes = await Promise.all(uniqueRecipeIds.map((id) => recipeProvider.getRecipe(id)));
    const recipesById = new Map(recipes.filter((recipe): recipe is Recipe => recipe !== null).map((r) => [r.id, r]));

    setGroups(buildShoppingList(entries, recipesById));
    setCheckedKeys(checked);
    setLoading(false);
  }, []);

  // Refetch on focus, same convention as PlannerScreen — right after
  // planning more slots and navigating back here.
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  async function toggle(item: ShoppingListItem) {
    const next = !checkedKeys.has(item.key);
    setCheckedKeys((prev) => {
      const updated = new Set(prev);
      if (next) {
        updated.add(item.key);
      } else {
        updated.delete(item.key);
      }
      return updated;
    });
    await setItemChecked(database, item.key, next);
  }

  async function handleClear() {
    await clearAllChecks(database);
    setCheckedKeys(new Set());
  }

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator />
      </View>
    );
  }

  if (groups.length === 0) {
    return (
      <View style={styles.center}>
        <Text style={styles.emptyState}>Nothing planned yet — fill a slot to build your shopping list.</Text>
      </View>
    );
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {groups.map((group) => (
        <View key={group.category} style={styles.group}>
          <Text style={styles.sectionHeading}>{GROCERY_CATEGORY_LABEL[group.category]}</Text>
          {group.items.map((item) => {
            const checked = checkedKeys.has(item.key);
            return (
              <View key={item.key} style={styles.row}>
                <ShoppingListCheckbox
                  checked={checked}
                  onToggle={() => toggle(item)}
                  label={checked ? `Uncheck ${item.name}` : `Check ${item.name}`}
                />
                <Text style={[styles.itemText, checked && styles.itemTextChecked]}>
                  {`${formatIngredientQuantity(item.quantity)} ${item.unit} ${item.name}`}
                </Text>
              </View>
            );
          })}
        </View>
      ))}

      {checkedKeys.size > 0 && (
        <Pressable style={styles.clearButton} onPress={handleClear} accessibilityRole="button">
          <Text style={styles.clearButtonText}>Clear checked items</Text>
        </Pressable>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FEFBE8' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: '#FEFBE8' },
  content: { padding: 20, paddingBottom: 40 },
  emptyState: { fontSize: 15, opacity: 0.7, textAlign: 'center' },
  group: { marginBottom: 20 },
  sectionHeading: { fontSize: 15, fontWeight: '600', color: '#1F2937', marginBottom: 8 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 0.5,
    borderColor: '#E5E7EB',
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginBottom: 6,
  },
  itemText: { fontSize: 15, color: '#1F2937', flexShrink: 1, textTransform: 'capitalize' },
  itemTextChecked: { color: '#9CA3AF', textDecorationLine: 'line-through' },
  clearButton: {
    marginTop: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#DC2626',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  clearButtonText: { color: '#DC2626', fontSize: 14, fontWeight: '600' },
});
