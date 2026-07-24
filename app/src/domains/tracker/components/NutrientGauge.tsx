import { StyleSheet, Text, View } from 'react-native';

import { STATUS_COLOR } from '../../../engine/statusPresentation';
import { NUTRIENT_STRUCTURE_FUNCTION_CAPTIONS } from '../../../engine/nutrientStructureFunctionCaptions';
import type { FitStatus, NutrientKey } from '../../../engine/types';

interface Props {
  nutrient: NutrientKey;
  label: string;
  value: number;
  limit: number;
  percentOfLimit: number;
  status: FitStatus;
  /** e.g. "mg", "mcg" — appended to value/limit in the accessibility label only, keeps the visual row terse. */
  unit?: string;
}

/**
 * "Nutrient threshold gauge" (design guide §2.5) — a horizontal progress
 * bar per nutrient, current intake vs. ceiling/floor, color-shifting
 * through the fit-state palette. Reused for both the Tracker's
 * vitamins/minerals grid (engine/micronutrients.ts output) and the
 * Planner's day forecast (PlannerDayForecast.tsx).
 *
 * The caption under every row is a fixed, non-personalized structure/
 * function statement (engine/nutrientStructureFunctionCaptions.ts) —
 * shown unconditionally for every nutrient, not just ones a logged
 * symptom happens to flag. This replaced a per-row "May relate to logged
 * {symptom}" caption (2026-07-24) that paired this row's own live,
 * personalized percentage with a named symptom — exactly the FDA/FTC
 * disease-claim pattern this app must avoid (a structure/function claim
 * describes the nutrient's normal biological role in general, never the
 * user's own data or a named ailment). See app/README.md "Nutrient
 * caption notes" for the full incident writeup.
 */
export default function NutrientGauge({ nutrient, label, value, limit, percentOfLimit, status, unit }: Props) {
  const pct = Math.round(percentOfLimit * 100);
  const color = STATUS_COLOR[status];
  const caption = NUTRIENT_STRUCTURE_FUNCTION_CAPTIONS[nutrient];
  // `value`/`limit` are running float sums and routinely land on
  // something like `56.31999999999999` — round to 1 decimal for the
  // screen-reader label (the only place this component surfaces them as
  // text at all; the bar itself only ever renders `pct`).
  const formatValue = (n: number) => {
    const rounded = Math.round(n * 10) / 10;
    return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
  };

  return (
    <View
      style={styles.container}
      accessibilityLabel={`${label}: ${formatValue(value)}${unit ?? ''} of ${formatValue(limit)}${unit ?? ''} target, ${pct}%`}
    >
      <View style={styles.row}>
        <Text style={styles.label}>{label}</Text>
        <Text style={[styles.percent, { color }]}>{pct}%</Text>
      </View>
      <View style={styles.track}>
        <View style={[styles.fill, { width: `${Math.min(100, Math.max(0, pct))}%`, backgroundColor: color }]} />
      </View>
      {caption && <Text style={styles.captionText}>{caption}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, minWidth: 130 },
  row: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 3 },
  label: { fontSize: 12, color: '#1F2937' },
  percent: { fontSize: 12, fontWeight: '600' },
  track: { height: 6, borderRadius: 999, backgroundColor: '#F1EFE8', overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 999 },
  captionText: { fontSize: 10, color: '#6B7280', marginTop: 3 },
});
