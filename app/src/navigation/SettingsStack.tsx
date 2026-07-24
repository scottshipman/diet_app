import { createNativeStackNavigator } from '@react-navigation/native-stack';

import SettingsScreen from '../domains/settings/screens/SettingsScreen';
import HsaFsaLetterScreen from '../domains/settings/screens/HsaFsaLetterScreen';
import FaqScreen from '../domains/settings/screens/FaqScreen';
import HealthDataConsentScreen from '../domains/settings/screens/HealthDataConsentScreen';
import ConditionPicker from '../domains/onboarding/components/ConditionPicker';
import SymptomChecklist from '../domains/onboarding/components/SymptomChecklist';
import FoodPreferencesForm from '../domains/onboarding/components/FoodPreferencesForm';
import NotificationPreferencesForm from '../domains/onboarding/components/NotificationPreferencesForm';
import HealthDataConsentGate from '../domains/onboarding/components/HealthDataConsentGate';
import type { SettingsStackParamList } from './types';

const Stack = createNativeStackNavigator<SettingsStackParamList>();

/**
 * Nested inside the Settings tab. Conditions/Symptoms/FoodPreferences/
 * NotificationPreferences mount the same components OnboardingStack uses
 * — the design guide calls for the onboarding wizard steps to double as
 * standalone editable Settings screens, not a second edit UI. Here,
 * "complete" means "go back" (Save), not "advance to the next step".
 *
 * Conditions and Symptoms are wrapped in HealthDataConsentGate, same as
 * OnboardingStack — a user reaching either screen directly from Settings
 * without having granted consent (or after revoking it via
 * HealthDataConsentScreen below) sees the consent form instead, per the
 * owner's explicit "must first collect consent prior to allowing editing
 * or adding" instruction.
 */
export default function SettingsStack() {
  return (
    <Stack.Navigator>
      <Stack.Screen name="SettingsHome" component={SettingsScreen} options={{ title: 'Customize Your Experience' }} />
      <Stack.Screen name="Conditions" options={{ title: 'Conditions' }}>
        {({ navigation }) => (
          <HealthDataConsentGate>
            <ConditionPicker onComplete={() => navigation.goBack()} submitLabel="Save" />
          </HealthDataConsentGate>
        )}
      </Stack.Screen>
      <Stack.Screen name="Symptoms" options={{ title: 'Symptoms' }}>
        {({ navigation }) => (
          <HealthDataConsentGate>
            <SymptomChecklist onComplete={() => navigation.goBack()} submitLabel="Save" />
          </HealthDataConsentGate>
        )}
      </Stack.Screen>
      <Stack.Screen name="FoodPreferences" options={{ title: 'Food preferences' }}>
        {({ navigation }) => <FoodPreferencesForm onComplete={() => navigation.goBack()} submitLabel="Save" />}
      </Stack.Screen>
      <Stack.Screen name="NotificationPreferences" options={{ title: 'Notifications' }}>
        {({ navigation }) => (
          <NotificationPreferencesForm onComplete={() => navigation.goBack()} submitLabel="Save" />
        )}
      </Stack.Screen>
      <Stack.Screen
        name="HsaFsaLetter"
        component={HsaFsaLetterScreen}
        options={{ title: 'HSA/FSA Letter' }}
      />
      <Stack.Screen name="Faq" component={FaqScreen} options={{ title: 'Help & FAQ' }} />
      <Stack.Screen
        name="HealthDataConsent"
        component={HealthDataConsentScreen}
        options={{ title: 'Health Data Consent' }}
      />
    </Stack.Navigator>
  );
}
