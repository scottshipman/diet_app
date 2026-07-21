import { useEffect, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { SeedRecipeProvider } from '../../../providers/mock/SeedRecipeProvider';
import type { RecipeSummary } from '../../../providers/RecipeProvider';
import type { CookbookStackScreenProps } from '../../../navigation/types';

type Props = CookbookStackScreenProps<'RecipeList'>;

const recipeProvider = new SeedRecipeProvider();

export default function RecipeListScreen({ navigation }: Props) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<RecipeSummary[]>([]);

  useEffect(() => {
    let cancelled = false;
    recipeProvider.searchRecipes(query).then((matches) => {
      if (!cancelled) {
        setResults(matches);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [query]);

  return (
    <View style={styles.container}>
      <TextInput
        style={styles.searchInput}
        placeholder="Search recipes"
        value={query}
        onChangeText={setQuery}
        accessibilityLabel="Search recipes"
      />
      <FlatList
        data={results}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <Pressable
            style={styles.row}
            onPress={() => navigation.navigate('RecipeDetail', { recipeId: item.id })}
          >
            <Text style={styles.recipeName}>{item.name}</Text>
            <Text style={styles.mealType}>{item.mealType}</Text>
          </Pressable>
        )}
        ListEmptyComponent={<Text style={styles.empty}>No recipes match your search.</Text>}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16, backgroundColor: '#FEFBE8' },
  searchInput: {
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 12,
    fontSize: 16,
  },
  row: { paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#F1F5F1' },
  recipeName: { fontSize: 16, fontWeight: '500' },
  mealType: { fontSize: 13, opacity: 0.6, textTransform: 'capitalize' },
  empty: { textAlign: 'center', opacity: 0.6, marginTop: 24 },
});
