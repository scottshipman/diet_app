import { Pressable, StyleSheet, Text } from 'react-native';

interface Props {
  checked: boolean;
  onToggle: () => void;
  label: string;
}

/**
 * Shared shopping-list-item checkbox (Phase 12) — mirrors
 * `domains/recipes/components/FavoriteToggle.tsx`'s exact pattern (plain
 * Unicode glyph, no icon library, even though `@expo/vector-icons` is a
 * dependency elsewhere for the tab bar) for consistency with this app's
 * one other interactive toggle affordance.
 */
export default function ShoppingListCheckbox({ checked, onToggle, label }: Props) {
  return (
    <Pressable onPress={onToggle} accessibilityRole="button" accessibilityLabel={label} hitSlop={8}>
      <Text style={[styles.glyph, checked && styles.checked]}>{checked ? '☑' : '☐'}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  glyph: { fontSize: 22, color: '#9CA3AF' },
  checked: { color: '#2FA84F' },
});
