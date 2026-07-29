import { createNativeStackNavigator } from '@react-navigation/native-stack';

import WelcomeScreen from '../domains/onboarding/screens/WelcomeScreen';
import ConditionPicker from '../domains/onboarding/components/ConditionPicker';
import SymptomChecklist from '../domains/onboarding/components/SymptomChecklist';
import HealthDataConsentGate from '../domains/onboarding/components/HealthDataConsentGate';
import FoodPreferencesForm from '../domains/onboarding/components/FoodPreferencesForm';
import NotificationPreferencesForm from '../domains/onboarding/components/NotificationPreferencesForm';
import OnboardingSummaryScreen from '../domains/onboarding/screens/OnboardingSummaryScreen';
import type { OnboardingStackParamList } from './types';

const Stack = createNativeStackNavigator<OnboardingStackParamList>();

/**
 * The onboarding wizard, matching all 6 steps of the design guide §1.1:
 * Welcome -> Conditions -> Symptoms -> FoodPreferences ->
 * NotificationPreferences -> Summary.
 *
 * Conditions/Symptoms/FoodPreferences/NotificationPreferences all mount
 * the exact same components SettingsStack uses for post-onboarding
 * editing — each navigator supplies its own onComplete callback inline,
 * rather than separate screen implementations.
 *
 * Conditions and Symptoms are additionally wrapped in
 * HealthDataConsentGate (Washington MHMDA / Nevada SB 370 — explicit,
 * separate consent required before collecting condition/symptom data).
 * Not a dedicated wizard step: the gate is a mount-time check on both
 * screens themselves, so SettingsStack's re-entry into the same
 * components (including after a Settings-driven revoke) gets the exact
 * same enforcement for free, with nothing to keep in sync between the
 * two navigators.
 *
 * Declining consent (2026-07-24, owner request) doesn't dead-end the
 * wizard: both gates' `onDecline` navigates straight to FoodPreferences,
 * since neither Conditions nor Symptoms can collect anything once
 * consent is declined — there's nothing left for either screen to do.
 * SettingsStack doesn't wire `onDecline` (no "next step" concept there;
 * declining just leaves the user on the gate). A user who finishes
 * onboarding this way has zero conditions selected, so
 * `data/onboardingStatus.ts`'s `markOnboardingFinished` (called from
 * OnboardingSummaryScreen's Finish button) is what still lets a return
 * visit skip straight to Main rather than re-showing Onboarding forever
 * — see that file's doc comment.
 *
 * **`returnToSummary` (owner-reported bug, fixed 2026-07-29):** Summary's
 * own "Edit" links pass this param when navigating here. Every step below
 * checks it and, when set, sends `onComplete` straight back to `Summary`
 * instead of the next linear step — without this, editing just Conditions
 * from Summary silently forced the user through Symptoms, FoodPreferences,
 * and NotificationPreferences again before they ever saw their edit
 * reflected, since each screen's `onComplete` was hardcoded to the
 * first-time linear order unconditionally. `onDecline` still always goes
 * to FoodPreferences regardless of this param — declining consent from an
 * edit-in-progress isn't a case this app needs to special-case further,
 * since FoodPreferences itself checks nothing about how it was reached.
 */
export default function OnboardingStack() {
  return (
    <Stack.Navigator>
      <Stack.Screen name="Welcome" component={WelcomeScreen} options={{ headerShown: false }} />
      <Stack.Screen name="Conditions" options={{ title: 'Conditions' }}>
        {({ navigation, route }) => {
          const returnToSummary = route.params?.returnToSummary ?? false;
          return (
            <HealthDataConsentGate onDecline={() => navigation.navigate('FoodPreferences')}>
              <ConditionPicker
                onComplete={() => navigation.navigate(returnToSummary ? 'Summary' : 'Symptoms')}
                submitLabel="Next"
              />
            </HealthDataConsentGate>
          );
        }}
      </Stack.Screen>
      <Stack.Screen name="Symptoms" options={{ title: 'Symptoms' }}>
        {({ navigation, route }) => {
          const returnToSummary = route.params?.returnToSummary ?? false;
          return (
            <HealthDataConsentGate onDecline={() => navigation.navigate('FoodPreferences')}>
              <SymptomChecklist
                onComplete={() => navigation.navigate(returnToSummary ? 'Summary' : 'FoodPreferences')}
                submitLabel="Next"
                helperText="Optional and skippable — log any symptoms you’re currently experiencing, or tap Next to skip."
              />
            </HealthDataConsentGate>
          );
        }}
      </Stack.Screen>
      <Stack.Screen name="FoodPreferences" options={{ title: 'Food preferences' }}>
        {({ navigation, route }) => {
          const returnToSummary = route.params?.returnToSummary ?? false;
          return (
            <FoodPreferencesForm
              onComplete={() => navigation.navigate(returnToSummary ? 'Summary' : 'NotificationPreferences')}
              submitLabel="Next"
            />
          );
        }}
      </Stack.Screen>
      <Stack.Screen name="NotificationPreferences" options={{ title: 'Notifications' }}>
        {({ navigation }) => (
          <NotificationPreferencesForm onComplete={() => navigation.navigate('Summary')} submitLabel="Next" />
        )}
      </Stack.Screen>
      <Stack.Screen name="Summary" component={OnboardingSummaryScreen} options={{ headerShown: false }} />
    </Stack.Navigator>
  );
}
