import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import OnboardingScreen from '../domains/onboarding/screens/OnboardingScreen';
import RecipeDetailScreen from '../domains/recipes/screens/RecipeDetailScreen';
import MainTabs from './MainTabs';
import type { RootStackParamList } from './types';

export type { RootStackParamList, MainTabParamList, SettingsStackParamList } from './types';

const Stack = createNativeStackNavigator<RootStackParamList>();

export default function RootNavigator() {
  return (
    <NavigationContainer>
      <Stack.Navigator initialRouteName="Onboarding">
        <Stack.Screen name="Onboarding" component={OnboardingScreen} options={{ headerShown: false }} />
        <Stack.Screen name="Main" component={MainTabs} options={{ headerShown: false }} />
        <Stack.Screen name="RecipeDetail" component={RecipeDetailScreen} options={{ title: 'Recipe Detail' }} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
