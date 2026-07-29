import type { CompositeScreenProps, NavigatorScreenParams } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import type { MealType } from '../providers/RecipeProvider';

/**
 * Navigation structure follows the design guide's §1.5 5-tab IA, not the
 * implementation plan's flat Phase 1 screen list (see app/README.md).
 *
 *   RootStack
 *     - Onboarding (OnboardingStack)
 *         - Welcome
 *         - Conditions
 *         - Symptoms
 *         - FoodPreferences
 *         - NotificationPreferences
 *         - Summary
 *     - Main (MainTabs)
 *         - Planner
 *         - Tracker
 *         - Cookbook (CookbookStack)
 *             - CookbookHome
 *             - RecipeList
 *         - Progress
 *         - SettingsTab (SettingsStack)
 *             - SettingsHome
 *             - Conditions
 *             - Symptoms
 *             - FoodPreferences
 *             - NotificationPreferences
 *             - HealthDataConsent
 *     - RecipeDetail (root-level so it overlays the tab bar, per design
 *       guide — recipe detail is reachable from Planner and Cookbook)
 *     - AddLogEntry (root-level, same reasoning as RecipeDetail — added
 *       Phase 5, reachable only from Tracker's "Add entry" button)
 *     - MealSuggestionChat (root-level, presented as a native modal —
 *       Phase 8, reachable only from Cookbook's "Ask for a suggestion"
 *       button, per the owner's decision since Planner's own suggestion
 *       sheet was never built in any numbered phase)
 *     - PlannerSuggestionSheet (root-level, presented as a native modal —
 *       Phase 11, the per-slot suggestion sheet the note above refers to.
 *       Reuses the same modal-presentation pattern as MealSuggestionChat
 *       rather than a real bottom-sheet library, per Phase 11's own
 *       engineering-judgment scoping note.)
 *     - PlanMyWeek (root-level, presented as a native modal — Phase 12,
 *       the rapid-fire "Plan my week" flow. Same modal tier as
 *       PlannerSuggestionSheet, since it's the same kind of quick
 *       in-and-out flow, just batched across all empty slots.)
 *     - ShoppingList (root-level, a regular pushed screen — Phase 12. Not
 *       a modal, unlike the two above: checking items off while actually
 *       shopping is a longer-dwell interaction, not a quick accept/
 *       dismiss action, so it gets its own back-navigable screen.)
 *
 * CookbookStack was added in Phase 4, per the owner's decision to nest
 * full recipe browse/search under Cookbook (List -> Detail) rather than
 * put it directly in the Cookbook tab screen — see app/README.md.
 *
 * OnboardingStack was added in Phase 2. Its Conditions/Symptoms screens
 * are the SAME components SettingsStack mounts (ConditionPicker /
 * SymptomChecklist) — each navigator injects a different onComplete
 * callback at the mount site, per the design guide's "reuse the wizard
 * steps as standalone editable screens" instruction. See app/README.md.
 */

export type RootStackParamList = {
  Onboarding: NavigatorScreenParams<OnboardingStackParamList> | undefined;
  Main: NavigatorScreenParams<MainTabParamList> | undefined;
  RecipeDetail: { recipeId: string } | undefined;
  /** `dateKey` (owner-requested backdated-entry feature, 2026-07-22) — a
   * 'YYYY-MM-DD' key for one of the Tracker's rolling-week day-strip days.
   * Set only when logging against a past day; omitted (not just `undefined`
   * — see TrackerScreen's "+ Add entry" handler) for today, so the entry
   * gets today's real current time same as before this feature existed. */
  AddLogEntry: { dateKey?: string } | undefined;
  /** `initialQuery` (Phase 12 follow-up) — set when reached from Tracker's
   * "Revise your plan" link, pre-filling and auto-asking the chat with the
   * offending nutrient's label rather than making the user retype it.
   * `undefined` is Cookbook's own normal "Ask for a suggestion" entry,
   * unchanged since Phase 8. */
  MealSuggestionChat: { initialQuery?: string } | undefined;
  PlannerSuggestionSheet: { plannedDate: string; mealSlot: MealType };
  PlanMyWeek: undefined;
  ShoppingList: undefined;
  /** A pushed (not modal) screen — reachable from any suggestion card
   * (Meal Suggestion Chat), letting the recipe be assigned directly to an
   * upcoming slot of its own meal type. Always reached via `.push(...)`,
   * not `.navigate(...)`, so repeated taps on different cards each get a
   * correctly-scoped fresh instance rather than resurfacing a stale one
   * still mounted earlier in the stack. */
  AddToPlan: { recipeId: string };
};

export type OnboardingStackParamList = {
  Welcome: undefined;
  /** `returnToSummary` (owner-reported bug, fixed 2026-07-29): set when
   * reached via Summary's own "Edit" link, so completing just this one
   * step navigates straight back to Summary instead of resuming the rest
   * of the linear wizard (Conditions -> Symptoms -> FoodPreferences ->
   * NotificationPreferences -> Summary) — the bug that made "Edit
   * Conditions" silently force a user back through every later step
   * before they could see their change reflected. Omitted (undefined) on
   * a normal first-time linear pass through onboarding. See
   * OnboardingStack.tsx and OnboardingSummaryScreen.tsx. */
  Conditions: { returnToSummary?: boolean } | undefined;
  Symptoms: { returnToSummary?: boolean } | undefined;
  FoodPreferences: { returnToSummary?: boolean } | undefined;
  NotificationPreferences: { returnToSummary?: boolean } | undefined;
  Summary: undefined;
};

export type MainTabParamList = {
  Planner: undefined;
  Tracker: undefined;
  Cookbook: NavigatorScreenParams<CookbookStackParamList> | undefined;
  Progress: undefined;
  SettingsTab: NavigatorScreenParams<SettingsStackParamList> | undefined;
};

export type CookbookStackParamList = {
  CookbookHome: undefined;
  /**
   * `pickMode` (Phase 11) — set when reached via the Planner suggestion
   * sheet's "search directly" path (a deep navigate from the root-level
   * `PlannerSuggestionSheet` modal into this same, otherwise-unchanged
   * browse/search screen). When present, selecting a recipe fills that
   * planner slot instead of navigating to RecipeDetail. `undefined` is
   * Cookbook's own normal browse/search entry, unchanged since Phase 4.
   */
  RecipeList: { pickMode?: { plannedDate: string; mealSlot: MealType } } | undefined;
};

export type SettingsStackParamList = {
  SettingsHome: undefined;
  Conditions: undefined;
  Symptoms: undefined;
  FoodPreferences: undefined;
  NotificationPreferences: undefined;
  HsaFsaLetter: undefined;
  Faq: undefined;
  HealthDataConsent: undefined;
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

export type CookbookStackScreenProps<T extends keyof CookbookStackParamList> = CompositeScreenProps<
  NativeStackScreenProps<CookbookStackParamList, T>,
  MainTabScreenProps<'Cookbook'>
>;

export type OnboardingStackScreenProps<T extends keyof OnboardingStackParamList> = CompositeScreenProps<
  NativeStackScreenProps<OnboardingStackParamList, T>,
  RootStackScreenProps<'Onboarding'>
>;
