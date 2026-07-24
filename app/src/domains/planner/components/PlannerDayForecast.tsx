import { StyleSheet, Text, View } from 'react-native';

import { STATUS_COLOR, STATUS_LABEL } from '../../../engine/statusPresentation';
import type { ConditionId, MicronutrientGridItem, MultiConditionEvaluation, NutrientProfile } from '../../../engine/types';
import MacroBreakdownBar from '../../tracker/components/MacroBreakdownBar';
import NutrientGauge from '../../tracker/components/NutrientGauge';
import { computeMacroBreakdown } from '../../../engine/aggregate';

interface Props {
  totalProfile: NutrientProfile;
  evaluation: MultiConditionEvaluation;
  micronutrientGrid: MicronutrientGridItem[];
  conditionNameById: Map<ConditionId, string>;
}

/**
 * Deterministic day-level forecast for the Planner's day view (owner
 * request, 2026-07-24) — calories/macros/micronutrient gauges summed
 * across the selected day's *planned* slots, deliberately the
 * no-network-call half of what the Tracker's summary panel shows.
 * Reuses `MacroBreakdownBar`/`NutrientGauge` verbatim (both already
 * generic over any `NutrientProfile`), computed via the same
 * `sumNutrientProfiles`/`evaluateNutrientProfile`/`buildMicronutrientGrid`
 * pipeline Tracker and the notification scheduler already use — no new
 * engine code.
 *
 * Deliberately omits, unlike `TrackerSummaryPanel`: consistency/streak
 * stats (derived from actual logged history, meaningless for a
 * not-yet-eaten planned day), and the LLM recap text (the
 * explicitly-deferred, Bedrock-costed half of this feature — see the
 * Planner-forecast discussion, 2026-07-24). Also never merges in
 * symptom-correlation extra rows the way TrackerSummaryPanel's grid can
 * (`micronutrientGrid` here is always the plain fixed-4 grid) — a
 * planned-but-not-yet-eaten day has nothing to correlate against.
 */
export default function PlannerDayForecast({ totalProfile, evaluation, micronutrientGrid, conditionNameById }: Props) {
  const breakdown = computeMacroBreakdown(totalProfile);

  return (
    <View style={styles.card}>
      <Text style={styles.heading}>Nutrition forecast</Text>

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
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: '#FFFFFF', borderRadius: 16, borderWidth: 0.5, borderColor: '#E5E7EB', padding: 14, marginTop: 4 },
  heading: { fontSize: 15, fontWeight: '700', color: '#1F2937', marginBottom: 10 },
  emptyState: { fontSize: 13, color: '#6B7280', marginBottom: 4 },
  pillRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 4 },
  pillBlock: { maxWidth: '100%' },
  pill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, alignSelf: 'flex-start' },
  pillText: { fontSize: 12, fontWeight: '600' },
  pillFact: { fontSize: 11, color: '#6B7280', marginTop: 2, maxWidth: 220 },
  divider: { borderTopWidth: 0.5, borderTopColor: '#E5E7EB', marginVertical: 14 },
  sectionHeading: { fontSize: 12, fontWeight: '600', color: '#6B7280', marginBottom: 8 },
  gaugeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  dashboardDisclaimer: { fontSize: 10, lineHeight: 14, color: '#9CA3AF', marginTop: 8 },
});
