import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';

import type { BadgeDefinition } from '../../../engine/gamification';
import { BADGE_ICONS } from './badgeIcons';

interface Props {
  definition: BadgeDefinition;
  earned: boolean;
  earnedAt?: Date;
}

/**
 * One cell in the Progress tab's badge case — icon-forward (owner
 * feedback 2026-07-23: the original text-only cell read as too dense for
 * a "fun/celebratory" gamification surface). Earned badges get a Trophy
 * Gold icon circle (design guide: "Badge icon backgrounds/borders only —
 * not for text", so the glyph, never body copy, carries the color) and
 * their earned date; unearned ones render locked/reduced-opacity (design
 * guide's explicit "forward motivation without being discouraging"
 * framing, §1.7/§5) with a lock glyph in place of the badge's own icon —
 * showing *which* icon a locked badge will eventually use would spoil it.
 */
export default function BadgeCell({ definition, earned, earnedAt }: Props) {
  return (
    <View style={[styles.cell, !earned && styles.cellLocked]}>
      <View style={[styles.iconCircle, earned ? styles.iconCircleEarned : styles.iconCircleLocked]}>
        <Ionicons name={earned ? BADGE_ICONS[definition.id] : 'lock-closed'} size={26} color={earned ? '#FFFFFF' : '#9CA3AF'} />
      </View>
      <Text style={[styles.name, !earned && styles.nameLocked]}>{definition.name}</Text>
      <Text style={styles.description} numberOfLines={2}>
        {definition.description}
      </Text>
      <Text style={styles.status}>
        {earned && earnedAt ? `Earned ${earnedAt.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })}` : 'Locked'}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  cell: {
    width: '47%',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 0.5,
    borderColor: '#E5E7EB',
    padding: 12,
  },
  cellLocked: { opacity: 0.7 },
  iconCircle: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  iconCircleEarned: { backgroundColor: '#FBBF24' },
  iconCircleLocked: { backgroundColor: '#F3F4F6' },
  name: { fontSize: 13, fontWeight: '700', color: '#1F2937', textAlign: 'center' },
  nameLocked: { color: '#6B7280' },
  description: { fontSize: 10, color: '#9CA3AF', marginTop: 3, lineHeight: 13, textAlign: 'center' },
  status: { fontSize: 11, fontWeight: '600', color: '#7C3AED', marginTop: 8 },
});
