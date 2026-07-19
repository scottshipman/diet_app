import type { CompositeScreenProps, NavigatorScreenParams } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';

/**
 * Navigation structure follows the design guide's §1.5 5-tab IA, not the
 * implementation plan's flat Phase 1 screen list (see app/README.md).
 *
 *   RootStack
 *     - Onboarding
 *     - Main (MainTabs)
 *         - Planner
 *         - Tracker
 *         - Cookbook
 *         - Progress
 *         - SettingsTab (SettingsStack)
 *             - SettingsHome
 *             - Conditions
 *             - Symptoms
 *     - RecipeDetail (root-level so it overlays the tab bar, per design
 *       guide — recipe detail is reachable from Planner and Cookbook)
 */

export type RootStackParamList = {
  Onboarding: undefined;
  Main: NavigatorScreenParams<MainTabParamList> | undefined;
  RecipeDetail: { recipeId: string } | undefined;
};

export type MainTabParamList = {
  Planner: undefined;
  Tracker: undefined;
  Cookbook: undefined;
  Progress: undefined;
  SettingsTab: NavigatorScreenParams<SettingsStackParamList> | undefined;
};

export type SettingsStackParamList = {
  SettingsHome: undefined;
  Conditions: undefined;
  Symptoms: undefined;
};

export type RootStackScreenProps<T extends keyof RootStackParamList> = NativeStackScreenProps<
  RootStackParamList,
  T
>;

export type MainTabScreenProps<T extends keyof MainTabParamList> = CompositeScreenProps<
  BottomTabScreenProps<MainTabParamList, T>,
  RootStackScreenProps<'Main'>
>;

export type SettingsStackScreenProps<T extends keyof SettingsStackParamList> =
  CompositeScreenProps<
    NativeStackScreenProps<SettingsStackParamList, T>,
    MainTabScreenProps<'SettingsTab'>
  >;
