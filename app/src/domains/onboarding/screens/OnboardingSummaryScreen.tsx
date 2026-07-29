import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';

import { database } from '../../../data';
import { getUserConditionSelections } from '../../../data/userConditions';
import { getUserSymptomEntries } from '../../../data/userSymptoms';
import { markOnboardingFinished } from '../../../data/onboardingStatus';
import { getFoodPreferences } from '../../../data/foodPreferences';
import type { FoodPreferencesData } from '../../../data/foodPreferences';
import { getNotificationPreferences } from '../../../data/notificationPreferences';
import type { NotificationPreferencesData } from '../../../data/notificationPreferences';
import {
  ALLERGY_OPTIONS,
  COOKING_TIME_OPTIONS,
  DIETARY_PATTERN_OPTIONS,
  EQUIPMENT_OPTIONS,
  conditions as conditionCatalog,
  symptomLibrary,
} from '../../../content';
import type { OnboardingStackScreenProps } from '../../../navigation/types';

type Props = OnboardingStackScreenProps<'Summary'>;

const conditionNameById = new Map(conditionCatalog.map((c) => [c.id, c.name]));
const symptomNameById = new Map(symptomLibrary.map((s) => [s.id, s.name]));
const dietaryPatternLabelById = new Map(DIETARY_PATTERN_OPTIONS.map((o) => [o.value, o.label]));
const allergyLabelById = new Map(ALLERGY_OPTIONS.map((o) => [o.value, o.label]));
const cookingTimeLabelById = new Map(COOKING_TIME_OPTIONS.map((o) => [o.value, o.label]));
const equipmentLabelById = new Map(EQUIPMENT_OPTIONS.map((o) => [o.value, o.label]));

const DAY_LABEL: Record<string, string> = {
  sunday: 'Sunday',
  monday: 'Monday',
  tuesday: 'Tuesday',
  wednesday: 'Wednesday',
  thursday: 'Thursday',
  friday: 'Friday',
  saturday: 'Saturday',
};

function formatFoodPreferencesRecap(prefs: FoodPreferencesData | null): string {
  if (!prefs) {
    return 'Not set yet.';
  }
  const parts: string[] = [];
  if (prefs.dietaryPattern) {
    parts.push(dietaryPatternLabelById.get(prefs.dietaryPattern) ?? prefs.dietaryPattern);
  }
  if (prefs.allergies.length > 0) {
    parts.push(`Avoiding: ${prefs.allergies.map((a) => allergyLabelById.get(a) ?? a).join(', ')}`);
  }
  if (prefs.dislikedIngredients.length > 0) {
    parts.push(`Dislikes: ${prefs.dislikedIngredients.join(', ')}`);
  }
  if (prefs.cookingTimePreference) {
    parts.push(cookingTimeLabelById.get(prefs.cookingTimePreference) ?? prefs.cookingTimePreference);
  }
  if (prefs.equipment.length > 0) {
    parts.push(`Equipment: ${prefs.equipment.map((e) => equipmentLabelById.get(e) ?? e).join(', ')}`);
  }
  return parts.length > 0 ? parts.join(' · ') : 'Nothing set — skipped.';
}

function formatNotificationRecap(prefs: NotificationPreferencesData | null): string {
  if (!prefs) {
    return 'Not set yet.';
  }
  const day = DAY_LABEL[prefs.weeklyReminderDay] ?? prefs.weeklyReminderDay;
  const checkIns = prefs.mealCheckInsEnabled
    ? `Meal check-ins on (${prefs.mealCheckInGranularity === 'digest' ? 'once a day' : 'per meal'}).`
    : 'Meal check-ins off.';
  return `Weekly reminder: ${day} at ${prefs.weeklyReminderTime}. ${checkIns}`;
}

/** Plain-language recap with edit links back to any step, per the design guide §1.1, step 6. */
export default function OnboardingSummaryScreen({ navigation }: Props) {
  const [loading, setLoading] = useState(true);
  const [finishing, setFinishing] = useState(false);
  const [finishError, setFinishError] = useState<string | null>(null);
  const [conditionNames, setConditionNames] = useState<string[]>([]);
  const [symptomNames, setSymptomNames] = useState<string[]>([]);
  const [foodPreferencesRecap, setFoodPreferencesRecap] = useState('');
  const [notificationRecap, setNotificationRecap] = useState('');

  /**
   * `useFocusEffect`, not a plain mount-only `useEffect` (owner-reported
   * bug, fixed 2026-07-29): editing Conditions/Symptoms from this screen's
   * own "Edit" links and returning here (see `returnToSummary` in
   * OnboardingStack.tsx) re-focuses this exact screen instance rather than
   * mounting a new one — a mount-only effect would keep showing whatever
   * was true the first time this screen was ever reached, even after a
   * real, successful save. Refetching on every focus is what makes the
   * recap trustworthy regardless of how this screen was reached.
   */
  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      setLoading(true);
      Promise.all([
        getUserConditionSelections(database),
        getUserSymptomEntries(database),
        getFoodPreferences(database),
        getNotificationPreferences(database),
      ]).then(([conditionSelections, symptomEntries, foodPreferences, notificationPreferences]) => {
        if (!cancelled) {
          setConditionNames(
            conditionSelections.map((s) => conditionNameById.get(s.conditionId) ?? s.conditionId)
          );
          setSymptomNames(symptomEntries.map((e) => symptomNameById.get(e.symptomId) ?? e.symptomId));
          setFoodPreferencesRecap(formatFoodPreferencesRecap(foodPreferences));
          setNotificationRecap(formatNotificationRecap(notificationPreferences));
          setLoading(false);
        }
      });
      return () => {
        cancelled = true;
      };
    }, [])
  );

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator />
      </View>
    );
  }

  /**
   * Written unconditionally, even when at least one condition was
   * selected — `hasCompletedOnboarding` only strictly needs this for the
   * zero-condition (declined-consent) path, but writing it every time
   * keeps the semantics simple ("reached Summary and tapped Finish") and
   * avoids a conditional the reader would have to reason about. See
   * data/onboardingStatus.ts.
   *
   * try/catch added 2026-07-29 (owner-reported bug): this used to have no
   * error handling at all — a thrown write error left `finishing` stuck
   * `true` forever, showing "Finishing…" on a permanently-disabled button
   * with zero feedback that anything had gone wrong. Now any failure
   * resets `finishing` and surfaces a real, re-triable error message
   * instead of hanging silently.
   */
  async function handleFinish() {
    setFinishing(true);
    setFinishError(null);
    try {
      await markOnboardingFinished(database);
      navigation.navigate('Main');
    } catch {
      setFinishing(false);
      setFinishError("Something went wrong finishing setup. Please try again.");
    }
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.heading}>You’re all set</Text>

      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionHeading}>Conditions</Text>
          <Pressable onPress={() => navigation.navigate('Conditions', { returnToSummary: true })}>
            <Text style={styles.editLink}>Edit</Text>
          </Pressable>
        </View>
        <Text style={styles.recap}>
          {conditionNames.length > 0 ? conditionNames.join(', ') : 'No conditions selected yet.'}
        </Text>
      </View>

      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionHeading}>Symptoms</Text>
          <Pressable onPress={() => navigation.navigate('Symptoms', { returnToSummary: true })}>
            <Text style={styles.editLink}>Edit</Text>
          </Pressable>
        </View>
        <Text style={styles.recap}>{symptomNames.length > 0 ? symptomNames.join(', ') : 'No symptoms logged.'}</Text>
      </View>

      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionHeading}>Food preferences</Text>
          <Pressable onPress={() => navigation.navigate('FoodPreferences', { returnToSummary: true })}>
            <Text style={styles.editLink}>Edit</Text>
          </Pressable>
        </View>
        <Text style={styles.recap}>{foodPreferencesRecap}</Text>
      </View>

      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionHeading}>Notifications</Text>
          <Pressable onPress={() => navigation.navigate('NotificationPreferences', { returnToSummary: true })}>
            <Text style={styles.editLink}>Edit</Text>
          </Pressable>
        </View>
        <Text style={styles.recap}>{notificationRecap}</Text>
      </View>

      {finishError && <Text style={styles.finishError}>{finishError}</Text>}
      <Pressable style={styles.finishButton} onPress={handleFinish} disabled={finishing}>
        <Text style={styles.finishButtonText}>{finishing ? 'Finishing…' : 'Finish'}</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FEFBE8' },
  content: { padding: 20 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: '#FEFBE8' },
  heading: { fontSize: 22, fontWeight: '600', marginBottom: 20 },
  section: { marginBottom: 20 },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  sectionHeading: { fontSize: 16, fontWeight: '600' },
  editLink: { fontSize: 14, color: '#2563EB' },
  recap: { fontSize: 15, opacity: 0.8 },
  finishError: { fontSize: 13, color: '#DC2626', marginTop: 12, textAlign: 'center' },
  finishButton: { marginTop: 12, paddingVertical: 14, borderRadius: 8, backgroundColor: '#111827', alignItems: 'center' },
  finishButtonText: { color: '#FFFFFF', fontSize: 16, fontWeight: '600' },
});
