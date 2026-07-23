import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';

import { database } from '../../../data';
import { computeGamificationSnapshot, type GamificationSnapshot } from '../gamificationSnapshot';
import BadgeCell from '../components/BadgeCell';
import BadgeEarnedToast from '../components/BadgeEarnedToast';

const EMPTY_SNAPSHOT: GamificationSnapshot = {
  dailyTrackingStreak: 0,
  weeklyFullPlanStreak: 0,
  xpTotal: 0,
  level: { level: 1, xpIntoLevel: 0, xpForNextLevel: 100 },
  badges: [],
  justEarnedBadges: [],
};

/**
 * Phase 14 — replaces the Phase 1 placeholder. Level/XP bar, active
 * streaks, and the badge case (design guide §1.7/§3). Streaks/XP/level
 * are always recomputed live on focus (never stored); badge-earning is
 * evaluated and persisted as a side effect of the same
 * `computeGamificationSnapshot` call — see that file's doc comment.
 *
 * Colors follow the design guide's dedicated gamification palette rather
 * than the app's default green (owner feedback 2026-07-23): Zest Purple
 * for the XP bar/level ("level-up moments, premium/achievement framing"),
 * Papaya for the daily streak ("streak-flame icon" is that color's named
 * role), Trophy Gold for badge icons (BadgeCell).
 */
export default function ProgressScreen() {
  const [loading, setLoading] = useState(true);
  const [snapshot, setSnapshot] = useState<GamificationSnapshot>(EMPTY_SNAPSHOT);

  const load = useCallback(async () => {
    const result = await computeGamificationSnapshot(database);
    setSnapshot(result);
    setLoading(false);
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator />
      </View>
    );
  }

  const { level, xpTotal, dailyTrackingStreak, weeklyFullPlanStreak, badges, justEarnedBadges } = snapshot;
  const progressToNextLevel = level.xpForNextLevel > 0 ? level.xpIntoLevel / level.xpForNextLevel : 0;

  return (
    <View style={styles.root}>
      <BadgeEarnedToast justEarnedBadges={justEarnedBadges} />
      <ScrollView style={styles.container} contentContainerStyle={styles.content}>
        <View style={styles.card}>
          <View style={styles.levelHeader}>
            <Text style={styles.levelLabel}>Level {level.level}</Text>
            <Text style={styles.xpLabel}>
              {level.xpIntoLevel}/{level.xpForNextLevel} XP · {xpTotal} total
            </Text>
          </View>
          <View style={styles.xpBarTrack}>
            <View style={[styles.xpBarFill, { width: `${Math.round(progressToNextLevel * 100)}%` }]} />
          </View>
        </View>

        <View style={styles.statRow}>
          <View style={styles.statTile}>
            <View style={styles.statHeader}>
              <Ionicons name="flame" size={16} color="#FF6B35" />
              <Text style={styles.statLabel}>Daily tracking streak</Text>
            </View>
            <Text style={styles.statValue}>{dailyTrackingStreak === 0 ? 'No active streak' : `${dailyTrackingStreak} days`}</Text>
          </View>
          <View style={styles.statTile}>
            <View style={styles.statHeader}>
              <Ionicons name="calendar" size={16} color="#7C3AED" />
              <Text style={styles.statLabel}>Weekly full-plan streak</Text>
            </View>
            <Text style={styles.statValue}>{weeklyFullPlanStreak === 0 ? 'No active streak' : `${weeklyFullPlanStreak} weeks`}</Text>
          </View>
        </View>

        <Text style={styles.sectionHeading}>Badges</Text>
        <View style={styles.badgeGrid}>
          {badges.map((badge) => (
            <BadgeCell key={badge.definition.id} definition={badge.definition} earned={badge.earned} earnedAt={badge.earnedAt} />
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  container: { flex: 1, backgroundColor: '#FEFBE8' },
  content: { padding: 16, paddingBottom: 32 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FEFBE8' },
  card: { backgroundColor: '#FFFFFF', borderRadius: 16, borderWidth: 0.5, borderColor: '#E5E7EB', padding: 14, marginBottom: 16 },
  levelHeader: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 8 },
  levelLabel: { fontSize: 18, fontWeight: '700', color: '#7C3AED' },
  xpLabel: { fontSize: 12, color: '#6B7280' },
  xpBarTrack: { height: 10, borderRadius: 999, backgroundColor: '#F1E9FE', overflow: 'hidden' },
  xpBarFill: { height: '100%', borderRadius: 999, backgroundColor: '#7C3AED' },
  statRow: { flexDirection: 'row', gap: 10, marginBottom: 16 },
  statTile: { flex: 1, backgroundColor: '#FFFFFF', borderRadius: 12, borderWidth: 0.5, borderColor: '#E5E7EB', padding: 12 },
  statHeader: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  statLabel: { fontSize: 12, fontWeight: '600', color: '#6B7280' },
  statValue: { fontSize: 16, fontWeight: '600', color: '#1F2937', marginTop: 6 },
  sectionHeading: { fontSize: 12, fontWeight: '600', color: '#6B7280', marginBottom: 8 },
  badgeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
});
