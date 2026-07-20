import { StyleSheet, Text, View } from 'react-native';

import type { MacroBreakdown } from '../../../engine/types';

/**
 * Macro breakdown chart (design guide §2.5) — a stacked-bar rendering of
 * protein/carbs/fat as calorie shares, plus fiber reported as a plain gram
 * figure alongside (see engine/aggregate.ts's computeMacroBreakdown for why
 * fiber isn't folded into the percentage split). Built as a stacked
 * horizontal bar rather than a donut deliberately — React Native's `View`
 * has no conic-gradient primitive (that's CSS-only, used in the plans/
 * mockup HTML), and adding a chart library (e.g. react-native-svg) is a new
 * native dependency this phase doesn't need, especially given this repo's
 * already-unverified native build (see app/README.md "Known
 * local-environment gaps").
 *
 * Colors are a small dedicated macro-color set (muted blue/orange/teal/tan)
 * per the design guide's explicit instruction to avoid reusing Alert Red or
 * Trophy Gold here, so this chart never visually competes with the
 * condition-fit or gamification palettes elsewhere on the same screen.
 */
const MACRO_COLORS = {
  protein: '#E8871E', // muted orange
  carbs: '#5B8DEF', // muted blue
  fat: '#0EA5A5', // teal
  fiber: '#C9A66B', // tan
};

interface Props {
  breakdown: MacroBreakdown;
}

export default function MacroBreakdownBar({ breakdown }: Props) {
  const { totalCalories, proteinG, carbsG, fatG, fiberG, proteinPct, carbsPct, fatPct } = breakdown;
  const hasData = proteinPct + carbsPct + fatPct > 0;

  return (
    <View>
      <Text style={styles.calories}>{Math.round(totalCalories)} kcal</Text>
      <View style={styles.track}>
        {hasData ? (
          <>
            <View style={[styles.segment, { flexGrow: carbsPct || 0.0001, backgroundColor: MACRO_COLORS.carbs }]} />
            <View style={[styles.segment, { flexGrow: proteinPct || 0.0001, backgroundColor: MACRO_COLORS.protein }]} />
            <View style={[styles.segment, { flexGrow: fatPct || 0.0001, backgroundColor: MACRO_COLORS.fat }]} />
          </>
        ) : (
          <View style={[styles.segment, { flexGrow: 1, backgroundColor: '#E5E7EB' }]} />
        )}
      </View>
      <View style={styles.legend}>
        <LegendRow color={MACRO_COLORS.carbs} label="Carbs" pct={carbsPct} grams={carbsG} />
        <LegendRow color={MACRO_COLORS.protein} label="Protein" pct={proteinPct} grams={proteinG} />
        <LegendRow color={MACRO_COLORS.fat} label="Fat" pct={fatPct} grams={fatG} />
        <LegendRow color={MACRO_COLORS.fiber} label="Fiber" grams={fiberG} />
      </View>
    </View>
  );
}

function LegendRow({ color, label, pct, grams }: { color: string; label: string; pct?: number; grams: number }) {
  return (
    <View style={styles.legendRow}>
      <View style={[styles.dot, { backgroundColor: color }]} />
      <Text style={styles.legendLabel}>{label}</Text>
      <Text style={styles.legendValue}>{pct !== undefined ? `${Math.round(pct * 100)}%` : `${Math.round(grams)}g`}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  calories: { fontSize: 15, fontWeight: '600', color: '#1F2937', marginBottom: 8 },
  track: { flexDirection: 'row', height: 10, borderRadius: 999, overflow: 'hidden', backgroundColor: '#F1EFE8' },
  segment: { height: '100%' },
  legend: { marginTop: 10, gap: 6 },
  legendRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  legendLabel: { fontSize: 12, color: '#1F2937', flex: 1 },
  legendValue: { fontSize: 12, color: '#6B7280' },
});
