import { createNativeStackNavigator } from '@react-navigation/native-stack';

import SettingsScreen from '../domains/settings/screens/SettingsScreen';
import ConditionsScreen from '../domains/onboarding/screens/ConditionsScreen';
import SymptomsScreen from '../domains/onboarding/screens/SymptomsScreen';
import type { SettingsStackParamList } from './types';

const Stack = createNativeStackNavigator<SettingsStackParamList>();

/**
 * Nested inside the Settings tab. Conditions/Symptoms screens live under
 * domains/onboarding (their conceptual owner per the architecture doc) but
 * mount here too — the design guide calls for the onboarding wizard steps
 * to double as standalone editable Settings screens, not a second edit UI.
 */
export default function SettingsStack() {
  return (
    <Stack.Navigator>
      <Stack.Screen name="SettingsHome" component={SettingsScreen} options={{ title: 'Settings' }} />
      <Stack.Screen name="Conditions" component={ConditionsScreen} />
      <Stack.Screen name="Symptoms" component={SymptomsScreen} />
    </Stack.Navigator>
  );
}
