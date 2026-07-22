import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { MealType } from '../../../providers/RecipeProvider';

export type MealTypeTab = 'all' | MealType;

export const MEAL_TYPE_TABS: [MealTypeTab, string][] = [
  ['all', 'All'],
  ['breakfast', 'Breakfast'],
  ['lunch', 'Lunch'],
  ['dinner', 'Dinner'],
  ['snack', 'Snack'],
];

interface Props {
  value: MealTypeTab;
  onChange: (tab: MealTypeTab) => void;
}

/**
 * All/Breakfast/Lunch/Dinner/Snack pill filter — introduced on Cookbook's
 * favorites list (Phase 11 follow-up), extracted here so Browse recipes
 * (RecipeListScreen) can reuse the identical control over the full corpus
 * rather than re-implementing it.
 */
export default function MealTypeTabs({ value, onChange }: Props) {
  return (
    <View style={styles.tabRow}>
      {MEAL_TYPE_TABS.map(([tabValue, label]) => (
        <Pressable
          key={tabValue}
          style={[styles.tab, value === tabValue && styles.tabActive]}
          onPress={() => onChange(tabValue)}
        >
          <Text style={[styles.tabText, value === tabValue && styles.tabTextActive]}>{label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  tabRow: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderRadius: 999,
    borderWidth: 0.5,
    borderColor: '#E5E7EB',
    padding: 3,
    marginBottom: 12,
  },
  tab: { flex: 1, paddingVertical: 8, borderRadius: 999, alignItems: 'center' },
  tabActive: { backgroundColor: '#2FA84F' },
  tabText: { fontSize: 12, fontWeight: '600', color: '#6B7280' },
  tabTextActive: { color: '#FFFFFF' },
});
