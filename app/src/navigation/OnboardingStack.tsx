import { createNativeStackNavigator } from '@react-navigation/native-stack';

import WelcomeScreen from '../domains/onboarding/screens/WelcomeScreen';
import ConditionPicker from '../domains/onboarding/components/ConditionPicker';
import SymptomChecklist from '../domains/onboarding/components/SymptomChecklist';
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
 */
export default function OnboardingStack() {
  return (
    <Stack.Navigator>
      <Stack.Screen name="Welcome" component={WelcomeScreen} options={{ headerShown: false }} />
      <Stack.Screen name="Conditions" options={{ title: 'Conditions' }}>
        {({ navigation }) => <ConditionPicker onComplete={() => navigation.navigate('Symptoms')} submitLabel="Next" />}
      </Stack.Screen>
      <Stack.Screen name="Symptoms" options={{ title: 'Symptoms' }}>
        {({ navigation }) => (
          <SymptomChecklist
            onComplete={() => navigation.navigate('FoodPreferences')}
            submitLabel="Next"
            helperText="Optional and skippable — log any symptoms you’re currently experiencing, or tap Next to skip."
          />
        )}
      </Stack.Screen>
      <Stack.Screen name="FoodPreferences" options={{ title: 'Food preferences' }}>
        {({ navigation }) => (
          <FoodPreferencesForm onComplete={() => navigation.navigate('NotificationPreferences')} submitLabel="Next" />
        )}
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
