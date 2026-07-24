import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { computeMacroBreakdown } from '../../../engine/aggregate';
import { STATUS_COLOR, STATUS_LABEL } from '../../../engine/statusPresentation';
import type { ConditionId, MicronutrientGridItem, MultiConditionEvaluation, NutrientProfile } from '../../../engine/types';
import MacroBreakdownBar from './MacroBreakdownBar';
import NutrientGauge from './NutrientGauge';

interface Props {
  totalProfile: NutrientProfile;
  evaluation: MultiConditionEvaluation;
  micronutrientGrid: MicronutrientGridItem[];
  conditionNameById: Map<ConditionId, string>;
  consistencyDaysTracked: number;
  consistencyWindowDays: number;
  /** Phase 14 — the design guide's §1.3 "visual tie-in to streak/badge
   * progress," so streaks/badges/recap read as one connected system
   * rather than three separate features. Full gamification detail (XP,
   * level, badge case) lives on the Progress tab; this is just the one
   * number relevant to a tracking session. */
  dailyTrackingStreak: number;
  recap: string;
  /** Phase 12 follow-up — renders a "Revise your plan" link under the
   * recap when provided; the caller (TrackerScreen) only passes this when
   * its deterministic evaluation actually flags a concern, so omitting it
   * (rather than passing a no-op) is how the link stays hidden. */
  onRevisePlan?: () => void;
}

/**
 * The Tracker's Running Summary panel (design guide §1.3 / §2.5's "Nutrient
 * summary panel" component) — consistency stat, per-condition
 * within-thresholds rollup, macro breakdown chart, and vitamins/minerals
 * grid, plus the placeholder recap (engine/recap.ts). One reusable
 * component for both Day and Week, per the design guide's explicit
 * instruction — the caller (TrackerScreen) supplies a different
 * `totalProfile`/`evaluation`/`micronutrientGrid` for each period, nothing
 * about this component itself is period-specific.
 *
 * No longer renders a "Symptom notes" box (removed 2026-07-24) — it used
 * to pair a live, personalized nutrient fact with a named symptom ("...,
 * which may relate to your logged fatigue"), which FDA/FTC guidance
 * treats as an impermissible disease/symptom-mitigation claim rather than
 * a permitted structure/function claim, regardless of the hedging
 * language. See app/README.md "Nutrient caption notes" for the full
 * writeup. The vitamins/minerals grid below still gets an extra row when
 * a logged symptom's correlated nutrient trends low
 * (engine/micronutrients.ts's `mergeSymptomCorrelationsIntoGrid`) — that
 * mechanism stayed, only the symptom-naming text was removed.
 */
export default function TrackerSummaryPanel({
  totalProfile,
  evaluation,
  micronutrientGrid,
  conditionNameById,
  consistencyDaysTracked,
  consistencyWindowDays,
  dailyTrackingStreak,
  recap,
  onRevisePlan,
}: Props) {
  const breakdown = computeMacroBreakdown(totalProfile);

  return (
    <View style={styles.card}>
      <View style={styles.statRow}>
        <View style={[styles.statTile, styles.consistencyTile]}>
          <Text style={styles.statLabel}>Consistency</Text>
          <Text style={styles.statValue}>
            {consistencyDaysTracked}/{consistencyWindowDays} days tracked
          </Text>
        </View>
        <View style={[styles.statTile, styles.streakTile]}>
          <View style={styles.streakLabelRow}>
            <Ionicons name="flame" size={14} color="#FF6B35" />
            <Text style={[styles.statLabel, styles.streakLabel]}>Streak</Text>
          </View>
          <Text style={styles.statValue}>
            {dailyTrackingStreak === 0
              ? 'No active streak'
              : `${dailyTrackingStreak}-day tracking streak`}
          </Text>
        </View>
      </View>

      {evaluation.perCondition.length === 0 ? (
        <Text style={styles.emptyState}>Add your conditions in Settings to see per-condition status here.</Text>
      ) : (
        <View style={styles.pillRow}>
          {evaluation.perCondition.map((c) => {
            const worstRule = c.ruleEvaluations
              .filter((r) => r.status !== 'not_evaluated')
              .sort((a, b) => (b.percentOfLimit ?? 0) - (a.percentOfLimit ?? 0))[0];
            return (
              <View key={c.conditionId} style={styles.pillBlock}>
                <View style={[styles.pill, { backgroundColor: `${STATUS_COLOR[c.status]}1A` }]}>
                  <Text style={[styles.pillText, { color: STATUS_COLOR[c.status] }]}>
                    {conditionNameById.get(c.conditionId) ?? c.conditionId}: {STATUS_LABEL[c.status]}
                  </Text>
                </View>
                {c.status !== 'fits' && worstRule ? <Text style={styles.pillFact}>{worstRule.fact}</Text> : null}
              </View>
            );
          })}
        </View>
      )}

      <View style={styles.divider} />
      <MacroBreakdownBar breakdown={breakdown} />

      <View style={styles.divider} />
      <Text style={styles.sectionHeading}>Vitamins &amp; minerals</Text>
      <View style={styles.gaugeGrid}>
        {micronutrientGrid.map((item) => (
          <NutrientGauge
            key={item.nutrient}
            nutrient={item.nutrient}
            label={item.label}
            value={item.value}
            limit={item.limit}
            percentOfLimit={item.percentOfLimit}
            status={item.status}
          />
        ))}
      </View>
      <Text style={styles.dashboardDisclaimer}>
        Nutrient estimates are for educational tracking only, based on USDA FoodData Central data. This tool does
        not evaluate symptoms or diagnose medical conditions.
      </Text>

      <View style={styles.recapBox}>
        <Text style={styles.recapText}>{recap}</Text>
        {onRevisePlan && (
          <Pressable onPress={onRevisePlan} accessibilityRole="button" style={styles.revisePlanLink}>
            <Text style={styles.revisePlanLinkText}>Revise your plan →</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: '#FFFFFF', borderRadius: 16, borderWidth: 0.5, borderColor: '#E5E7EB', padding: 14 },
  statRow: { flexDirection: 'row', gap: 10, marginBottom: 12 },
  statTile: { flex: 1, borderRadius: 12, padding: 10 },
  consistencyTile: { backgroundColor: '#E6F7EF' },
  streakTile: { backgroundColor: '#FFF1EA' },
  streakLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  streakLabel: { color: '#C2410C' },
  statLabel: { fontSize: 12, fontWeight: '600', color: '#1B8A5A' },
  statValue: { fontSize: 16, fontWeight: '600', color: '#1F2937', marginTop: 2 },
  emptyState: { fontSize: 13, color: '#6B7280', marginBottom: 12 },
  pillRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 4 },
  pillBlock: { maxWidth: '100%' },
  pill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, alignSelf: 'flex-start' },
  pillText: { fontSize: 12, fontWeight: '600' },
  pillFact: { fontSize: 11, color: '#6B7280', marginTop: 2, maxWidth: 220 },
  divider: { borderTopWidth: 0.5, borderTopColor: '#E5E7EB', marginVertical: 14 },
  sectionHeading: { fontSize: 12, fontWeight: '600', color: '#6B7280', marginBottom: 8 },
  gaugeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  dashboardDisclaimer: { fontSize: 10, lineHeight: 14, color: '#9CA3AF', marginTop: 8 },
  recapBox: { marginTop: 14, backgroundColor: '#FEFBE8', borderRadius: 12, padding: 10 },
  recapText: { fontSize: 13, color: '#1F2937', lineHeight: 18 },
  revisePlanLink: { marginTop: 8 },
  revisePlanLinkText: { fontSize: 13, fontWeight: '600', color: '#1B8A5A' },
});
