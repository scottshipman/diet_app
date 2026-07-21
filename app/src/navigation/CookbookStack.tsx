import { createNativeStackNavigator } from '@react-navigation/native-stack';

import CookbookScreen from '../domains/recipes/screens/CookbookScreen';
import RecipeListScreen from '../domains/recipes/screens/RecipeListScreen';
import type { CookbookStackParamList } from './types';

const Stack = createNativeStackNavigator<CookbookStackParamList>();

/**
 * Nested inside the Cookbook tab, added in Phase 4. The design guide
 * frames the Cookbook tab itself as "saved/favorited recipes" (favoriting
 * wasn't built yet at the time), with full corpus browse/search reached
 * separately — nesting RecipeList here (rather than putting browse/search
 * directly in CookbookScreen) meant adding real favorites later wouldn't
 * require renavigating. Phase 11 added real favoriting exactly as
 * anticipated, with no change needed to this stack's shape. See
 * app/README.md for the full reasoning.
 */
export default function CookbookStack() {
  return (
    <Stack.Navigator>
      <Stack.Screen name="CookbookHome" component={CookbookScreen} options={{ title: 'Cookbook' }} />
      <Stack.Screen name="RecipeList" component={RecipeListScreen} options={{ title: 'Browse Recipes' }} />
    </Stack.Navigator>
  );
}
