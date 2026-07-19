import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import OnboardingScreen from '../domains/onboarding/screens/OnboardingScreen';
import ConditionsScreen from '../domains/onboarding/screens/ConditionsScreen';
import SymptomsScreen from '../domains/onboarding/screens/SymptomsScreen';
import HomeTrackerScreen from '../domains/tracker/screens/HomeTrackerScreen';
import RecipesScreen from '../domains/recipes/screens/RecipesScreen';
import RecipeDetailScreen from '../domains/recipes/screens/RecipeDetailScreen';
import SettingsScreen from '../domains/settings/screens/SettingsScreen';

/**
 * Phase 1 shell: the flat screen list from the implementation plan's Phase 1
 * section, not the design guide's 5-tab IA (deferred — see README).
 */
export type RootStackParamList = {
  Home: undefined;
  Onboarding: undefined;
  Conditions: undefined;
  Symptoms: undefined;
  Recipes: undefined;
  RecipeDetail: { recipeId: string } | undefined;
  Settings: undefined;
};

const Stack = createNativeStackNavigator<RootStackParamList>();

export default function RootNavigator() {
  return (
    <NavigationContainer>
      <Stack.Navigator initialRouteName="Home">
        <Stack.Screen name="Home" component={HomeTrackerScreen} options={{ title: 'Home / Tracker' }} />
        <Stack.Screen name="Onboarding" component={OnboardingScreen} />
        <Stack.Screen name="Conditions" component={ConditionsScreen} />
        <Stack.Screen name="Symptoms" component={SymptomsScreen} />
        <Stack.Screen name="Recipes" component={RecipesScreen} />
        <Stack.Screen name="RecipeDetail" component={RecipeDetailScreen} options={{ title: 'Recipe Detail' }} />
        <Stack.Screen name="Settings" component={SettingsScreen} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
