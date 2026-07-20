import { createNativeStackNavigator } from '@react-navigation/native-stack';

import CookbookScreen from '../domains/recipes/screens/CookbookScreen';
import RecipeListScreen from '../domains/recipes/screens/RecipeListScreen';
import type { CookbookStackParamList } from './types';

const Stack = createNativeStackNavigator<CookbookStackParamList>();

/**
 * Nested inside the Cookbook tab, added in Phase 4. The design guide
 * frames the Cookbook tab itself as "saved/favorited recipes" (favoriting
 * isn't built yet), with full corpus browse/search reached separately —
 * nesting RecipeList here (rather than putting browse/search directly in
 * CookbookScreen) means adding real favorites later won't require
 * renavigating. See app/README.md for the full reasoning.
 */
export default function CookbookStack() {
  return (
    <Stack.Navigator>
      <Stack.Screen name="CookbookHome" component={CookbookScreen} options={{ title: 'Cookbook' }} />
      <Stack.Screen name="RecipeList" component={RecipeListScreen} options={{ title: 'Browse Recipes' }} />
    </Stack.Navigator>
  );
}
