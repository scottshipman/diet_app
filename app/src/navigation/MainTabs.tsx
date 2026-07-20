import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';

import PlannerScreen from '../domains/planner/screens/PlannerScreen';
import TrackerScreen from '../domains/tracker/screens/TrackerScreen';
import CookbookStack from './CookbookStack';
import ProgressScreen from '../domains/gamification/screens/ProgressScreen';
import SettingsStack from './SettingsStack';
import type { MainTabParamList } from './types';

const Tab = createBottomTabNavigator<MainTabParamList>();

/** Bottom tab bar per the design guide's §1.5 Navigation Map — 5 tabs, Planner first/default. */
export default function MainTabs() {
  return (
    <Tab.Navigator initialRouteName="Planner">
      <Tab.Screen name="Planner" component={PlannerScreen} />
      <Tab.Screen name="Tracker" component={TrackerScreen} />
      <Tab.Screen name="Cookbook" component={CookbookStack} options={{ title: 'Cookbook', headerShown: false }} />
      <Tab.Screen name="Progress" component={ProgressScreen} />
      <Tab.Screen name="SettingsTab" component={SettingsStack} options={{ title: 'Settings', headerShown: false }} />
    </Tab.Navigator>
  );
}
