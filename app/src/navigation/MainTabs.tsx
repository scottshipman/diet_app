import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';

import PlannerScreen from '../domains/planner/screens/PlannerScreen';
import TrackerScreen from '../domains/tracker/screens/TrackerScreen';
import CookbookStack from './CookbookStack';
import ProgressScreen from '../domains/gamification/screens/ProgressScreen';
import SettingsStack from './SettingsStack';
import type { MainTabParamList } from './types';

const Tab = createBottomTabNavigator<MainTabParamList>();

type IoniconName = ComponentProps<typeof Ionicons>['name'];

/**
 * Per-tab icon pair (outline when inactive, filled when active — the
 * standard nav convention for a clear active-state signal), owner-
 * approved 2026-07-22: calendar (Planner, matches the weekly grid),
 * nutrition (Tracker, Ionicons' own food/nutrition glyph), book (Cookbook,
 * "recipes as a book," deliberately distinct from Tracker's food imagery),
 * trophy (Progress, a general achievement symbol covering levels/streaks/
 * badges together), gear (Settings, the owner's own suggestion).
 */
const TAB_ICONS: Record<keyof MainTabParamList, [IoniconName, IoniconName]> = {
  Planner: ['calendar-outline', 'calendar'],
  Tracker: ['nutrition-outline', 'nutrition'],
  Cookbook: ['book-outline', 'book'],
  Progress: ['trophy-outline', 'trophy'],
  SettingsTab: ['settings-outline', 'settings'],
};

function makeTabBarIcon(tab: keyof MainTabParamList) {
  const [outline, filled] = TAB_ICONS[tab];
  return ({ focused, color, size }: { focused: boolean; color: string; size: number }) => (
    <Ionicons name={focused ? filled : outline} size={size} color={color} />
  );
}

/** Bottom tab bar per the design guide's §1.5 Navigation Map — 5 tabs, Planner first/default. */
export default function MainTabs() {
  return (
    <Tab.Navigator initialRouteName="Planner">
      <Tab.Screen name="Planner" component={PlannerScreen} options={{ tabBarIcon: makeTabBarIcon('Planner') }} />
      <Tab.Screen name="Tracker" component={TrackerScreen} options={{ tabBarIcon: makeTabBarIcon('Tracker') }} />
      <Tab.Screen
        name="Cookbook"
        component={CookbookStack}
        options={{ title: 'Cookbook', headerShown: false, tabBarIcon: makeTabBarIcon('Cookbook') }}
      />
      <Tab.Screen name="Progress" component={ProgressScreen} options={{ tabBarIcon: makeTabBarIcon('Progress') }} />
      <Tab.Screen
        name="SettingsTab"
        component={SettingsStack}
        options={{ title: 'Settings', headerShown: false, tabBarIcon: makeTabBarIcon('SettingsTab') }}
      />
    </Tab.Navigator>
  );
}
