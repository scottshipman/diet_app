import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { database } from '../../../data';
import { getNotificationPreferences, saveNotificationPreferences } from '../../../data/notificationPreferences';
import type { MealCheckInGranularity, WeeklyReminderDay } from '../../../data/notificationPreferences';
import { recomputeAndScheduleNotifications } from '../../notifications/notificationScheduler';

const DAY_OPTIONS: { value: WeeklyReminderDay; label: string }[] = [
  { value: 'sunday', label: 'Sun' },
  { value: 'monday', label: 'Mon' },
  { value: 'tuesday', label: 'Tue' },
  { value: 'wednesday', label: 'Wed' },
  { value: 'thursday', label: 'Thu' },
  { value: 'friday', label: 'Fri' },
  { value: 'saturday', label: 'Sat' },
];

/**
 * Curated preset time slots rather than a full time-of-day picker —
 * avoids adding a native time-picker dependency (this app already has
 * enough native-module surface via WatermelonDB) for a preference that
 * doesn't need minute-level precision. See app/README.md "Notification
 * preferences notes" if a real time picker is wanted later.
 */
const TIME_OPTIONS: { value: string; label: string }[] = [
  { value: '08:00', label: 'Morning (8:00 AM)' },
  { value: '12:00', label: 'Midday (12:00 PM)' },
  { value: '15:00', label: 'Afternoon (3:00 PM)' },
  { value: '18:00', label: 'Evening (6:00 PM)' },
  { value: '21:00', label: 'Night (9:00 PM)' },
];

const GRANULARITY_OPTIONS: { value: MealCheckInGranularity; label: string }[] = [
  { value: 'digest', label: 'Once a day (digest)' },
  { value: 'per_meal', label: 'Each meal separately' },
];

export interface NotificationPreferencesFormProps {
  onComplete: () => void;
  submitLabel: string;
}

export default function NotificationPreferencesForm({ onComplete, submitLabel }: NotificationPreferencesFormProps) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [weeklyReminderDay, setWeeklyReminderDay] = useState<WeeklyReminderDay | null>(null);
  const [weeklyReminderTime, setWeeklyReminderTime] = useState<string | null>(null);
  const [mealCheckInsEnabled, setMealCheckInsEnabled] = useState(false);
  const [mealCheckInGranularity, setMealCheckInGranularity] = useState<MealCheckInGranularity>('digest');

  useEffect(() => {
    let cancelled = false;
    getNotificationPreferences(database).then((prefs) => {
      if (!cancelled) {
        if (prefs) {
          setWeeklyReminderDay(prefs.weeklyReminderDay);
          setWeeklyReminderTime(prefs.weeklyReminderTime);
          setMealCheckInsEnabled(prefs.mealCheckInsEnabled);
          setMealCheckInGranularity(prefs.mealCheckInGranularity);
        }
        setLoading(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const canSave = weeklyReminderDay !== null && weeklyReminderTime !== null;

  async function handleSave() {
    if (!canSave) {
      return;
    }
    setSaving(true);
    await saveNotificationPreferences(database, {
      weeklyReminderDay: weeklyReminderDay!,
      weeklyReminderTime: weeklyReminderTime!,
      mealCheckInsEnabled,
      mealCheckInGranularity,
    });
    // Request OS permission right away — the natural, expected moment
    // (right after the user opts in), rather than only lazily on a later
    // app launch/foreground. Also schedules this user's first
    // notifications immediately, covering the brand-new-user path that
    // RootNavigator's launch/foreground triggers don't reach until their
    // *next* app open (see notificationScheduler.ts's doc comment).
    recomputeAndScheduleNotifications(database);
    setSaving(false);
    onComplete();
  }

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator />
      </View>
    );
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.heading}>Notifications</Text>

      <Text style={styles.sectionHeading}>Weekly planning reminder</Text>
      <Text style={styles.sectionSubtext}>Choose a day and time — there’s no default, this is entirely up to you.</Text>
      <View style={styles.chipRow}>
        {DAY_OPTIONS.map((option) => {
          const selected = weeklyReminderDay === option.value;
          return (
            <Pressable
              key={option.value}
              style={[styles.chip, selected && styles.chipSelected]}
              onPress={() => setWeeklyReminderDay(option.value)}
            >
              <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{option.label}</Text>
            </Pressable>
          );
        })}
      </View>
      <View style={styles.chipRow}>
        {TIME_OPTIONS.map((option) => {
          const selected = weeklyReminderTime === option.value;
          return (
            <Pressable
              key={option.value}
              style={[styles.chip, selected && styles.chipSelected]}
              onPress={() => setWeeklyReminderTime(option.value)}
            >
              <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{option.label}</Text>
            </Pressable>
          );
        })}
      </View>

      <Text style={styles.sectionHeading}>Meal check-in prompts</Text>
      <Text style={styles.sectionSubtext}>
        After a planned meal's time passes, get a reminder to log it — entirely optional.
      </Text>
      <Pressable
        style={[styles.toggle, mealCheckInsEnabled && styles.toggleOn]}
        onPress={() => setMealCheckInsEnabled((prev) => !prev)}
      >
        <Text style={[styles.toggleText, mealCheckInsEnabled && styles.toggleTextOn]}>
          Meal check-in prompts: {mealCheckInsEnabled ? 'On' : 'Off'}
        </Text>
      </Pressable>

      {mealCheckInsEnabled && (
        <View style={[styles.chipRow, styles.granularityRow]}>
          {GRANULARITY_OPTIONS.map((option) => {
            const selected = mealCheckInGranularity === option.value;
            return (
              <Pressable
                key={option.value}
                style={[styles.chip, selected && styles.chipSelected]}
                onPress={() => setMealCheckInGranularity(option.value)}
              >
                <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{option.label}</Text>
              </Pressable>
            );
          })}
        </View>
      )}

      {!canSave && <Text style={styles.hint}>Pick a day and time for the weekly reminder to continue.</Text>}

      <Pressable style={[styles.submitButton, !canSave && styles.submitButtonDisabled]} onPress={handleSave} disabled={saving || !canSave}>
        <Text style={styles.submitButtonText}>{saving ? 'Saving…' : submitLabel}</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FEFBE8' },
  content: { padding: 20 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: '#FEFBE8' },
  heading: { fontSize: 22, fontWeight: '700', marginBottom: 4, color: '#1F2937' },
  sectionHeading: { fontSize: 16, fontWeight: '600', marginTop: 16, marginBottom: 4, color: '#1B8A5A' },
  sectionSubtext: { fontSize: 13, opacity: 0.7, marginBottom: 10, color: '#1F2937' },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 },
  granularityRow: { marginTop: 12 },
  chip: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    backgroundColor: '#FFFFFF',
  },
  chipSelected: { backgroundColor: '#1B8A5A', borderColor: '#1B8A5A' },
  chipText: { fontSize: 14, color: '#1F2937' },
  chipTextSelected: { color: '#FFFFFF', fontWeight: '600' },
  toggle: {
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    backgroundColor: '#FFFFFF',
    alignSelf: 'flex-start',
  },
  toggleOn: { backgroundColor: '#1B8A5A', borderColor: '#1B8A5A' },
  toggleText: { fontSize: 14, color: '#1F2937' },
  toggleTextOn: { color: '#FFFFFF', fontWeight: '600' },
  hint: { fontSize: 13, color: '#DC2626', marginTop: 12 },
  submitButton: {
    marginTop: 16,
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: '#1B8A5A',
    alignItems: 'center',
  },
  submitButtonDisabled: { backgroundColor: '#9CA3AF' },
  submitButtonText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
});
