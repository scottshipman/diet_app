import { StyleSheet, Text, View } from 'react-native';

import { STATUS_COLOR } from '../../../engine/statusPresentation';
import type { FitStatus } from '../../../engine/types';

interface Props {
  label: string;
  value: number;
  limit: number;
  percentOfLimit: number;
  status: FitStatus;
  /** e.g. "mg", "mcg" — appended to value/limit in the accessibility label only, keeps the visual row terse. */
  unit?: string;
  /** Phase 9 — "may relate to your logged X" caption, shown for a row a
   * currently-logged symptom names (engine/micronutrients.ts's
   * `mergeSymptomCorrelationsIntoGrid`). The design guide's own
   * "highlighted row" instruction — this caption plus the caution color
   * already applied via `status` together are the "highlight", no
   * separate visual treatment needed. */
  relatedSymptoms?: string[];
}

/**
 * "Nutrient threshold gauge" (design guide §2.5) — a horizontal progress
 * bar per nutrient, current intake vs. ceiling/floor, color-shifting
 * through the fit-state palette. Reused for both the Tracker's
 * vitamins/minerals grid (engine/micronutrients.ts output) and could be
 * reused for a future per-rule ceiling/floor display elsewhere.
 */
export default function NutrientGauge({ label, value, limit, percentOfLimit, status, unit, relatedSymptoms }: Props) {
  const pct = Math.round(percentOfLimit * 100);
  const color = STATUS_COLOR[status];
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
      {relatedSymptoms && relatedSymptoms.length > 0 && (
        <Text style={styles.symptomCaption}>May relate to logged {relatedSymptoms.join(', ')}</Text>
      )}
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
  symptomCaption: { fontSize: 10, color: '#6B7280', marginTop: 3 },
});
