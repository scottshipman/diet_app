import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, View } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { database } from '../data';
import { hasCompletedOnboarding } from '../data/onboardingStatus';
import { recomputeAndScheduleNotifications } from '../domains/notifications/notificationScheduler';
import OnboardingStack from './OnboardingStack';
import RecipeDetailScreen from '../domains/recipes/screens/RecipeDetailScreen';
import MealSuggestionChatScreen from '../domains/recipes/screens/MealSuggestionChatScreen';
import AddToPlanScreen from '../domains/recipes/screens/AddToPlanScreen';
import PlannerSuggestionSheetScreen from '../domains/planner/screens/PlannerSuggestionSheetScreen';
import PlanMyWeekScreen from '../domains/planner/screens/PlanMyWeekScreen';
import ShoppingListScreen from '../domains/planner/screens/ShoppingListScreen';
import AddLogEntryScreen from '../domains/tracker/screens/AddLogEntryScreen';
import MainTabs from './MainTabs';
import type { RootStackParamList } from './types';

export type { RootStackParamList, MainTabParamList, SettingsStackParamList } from './types';

const Stack = createNativeStackNavigator<RootStackParamList>();

export default function RootNavigator() {
  // Per the owner's decision (Phase 2, 2026-07-19): skip straight to Main
  // on a returning launch instead of always showing Onboarding regardless
  // of prior completion (Phase 1's behavior). `initialRouteName` on
  // Stack.Navigator isn't reactive after first mount, so the whole
  // navigator waits behind this one-time async check rather than mounting
  // with a default and redirecting.
  const [initialRouteName, setInitialRouteName] = useState<'Onboarding' | 'Main' | null>(null);
  // Notifications (2026-07-24): recomputed/scheduled on app launch and
  // every foreground resume — the only two triggers available in an
  // Expo-managed app with no general-purpose background execution (see
  // notificationScheduler.ts's doc comment). Only for a *returning* user
  // (onboarding already complete) — a brand-new user's first scheduling
  // pass happens right after NotificationPreferencesForm saves instead,
  // since prompting for OS notification permission before onboarding
  // even starts would be premature. `onboardingCompleteRef` lets the
  // AppState listener (added once, on mount) know the current state
  // without re-subscribing every time it changes.
  const onboardingCompleteRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    hasCompletedOnboarding(database).then((completed) => {
      if (!cancelled) {
        setInitialRouteName(completed ? 'Main' : 'Onboarding');
        onboardingCompleteRef.current = completed;
        if (completed) {
          recomputeAndScheduleNotifications(database);
        }
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active' && onboardingCompleteRef.current) {
        recomputeAndScheduleNotifications(database);
      }
    });
    return () => subscription.remove();
  }, []);

  if (initialRouteName === null) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator />
      </View>
    );
  }

  return (
    <NavigationContainer>
      <Stack.Navigator initialRouteName={initialRouteName}>
        <Stack.Screen name="Onboarding" component={OnboardingStack} options={{ headerShown: false }} />
        <Stack.Screen name="Main" component={MainTabs} options={{ headerShown: false }} />
        <Stack.Screen name="RecipeDetail" component={RecipeDetailScreen} options={{ title: 'Recipe Detail' }} />
        <Stack.Screen name="AddLogEntry" component={AddLogEntryScreen} options={{ title: 'Add Entry' }} />
        <Stack.Screen
          name="MealSuggestionChat"
          component={MealSuggestionChatScreen}
          options={{ title: 'Ask for a suggestion', presentation: 'modal' }}
        />
        <Stack.Screen
          name="PlannerSuggestionSheet"
          component={PlannerSuggestionSheetScreen}
          options={{ title: 'Plan this meal', presentation: 'modal' }}
        />
        <Stack.Screen
          name="PlanMyWeek"
          component={PlanMyWeekScreen}
          options={{ title: 'Plan my week', presentation: 'modal' }}
        />
        <Stack.Screen name="ShoppingList" component={ShoppingListScreen} options={{ title: 'Shopping List' }} />
        <Stack.Screen name="AddToPlan" component={AddToPlanScreen} options={{ title: 'Add to Plan' }} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
