import { Pressable, StyleSheet, Text } from 'react-native';

interface Props {
  favorited: boolean;
  onToggle: () => void;
  /** Slightly larger hit target for Recipe Detail's standalone placement vs. a compact list row. */
  size?: 'small' | 'large';
}

/**
 * Shared favorite/save toggle (Phase 11) — one affordance reused on every
 * recipe-card surface (Recipe Detail, Recipe List, Meal Suggestion Chat's
 * result cards, the Planner suggestion sheet) rather than a one-off per
 * screen, per the phase's own scoping note. No icon library anywhere else
 * in this app (every other status indicator is a plain colored dot/pill/
 * text), so this uses a plain Unicode heart glyph rather than introducing
 * one just for this.
 */
export default function FavoriteToggle({ favorited, onToggle, size = 'small' }: Props) {
  return (
    <Pressable
      onPress={onToggle}
      accessibilityRole="button"
      accessibilityLabel={favorited ? 'Remove from favorites' : 'Add to favorites'}
      hitSlop={8}
    >
      <Text style={[styles.glyph, size === 'large' && styles.glyphLarge, favorited && styles.favorited]}>
        {favorited ? '♥' : '♡'}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  glyph: { fontSize: 18, color: '#9CA3AF' },
  glyphLarge: { fontSize: 26 },
  favorited: { color: '#2FA84F' },
});
