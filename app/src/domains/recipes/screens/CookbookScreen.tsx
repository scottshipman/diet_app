import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';
import type { CookbookStackScreenProps } from '../../../navigation/types';

type Props = CookbookStackScreenProps<'CookbookHome'>;

export default function CookbookScreen({ navigation }: Props) {
  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>Cookbook</Text>
      <Text style={styles.body}>
        Saved recipes land once favoriting is built. Browse the full recipe corpus below.
      </Text>
      <Pressable style={styles.link} onPress={() => navigation.navigate('RecipeList')}>
        <Text style={styles.linkText}>Browse recipes</Text>
      </Pressable>
      <Pressable style={styles.link} onPress={() => navigation.navigate('MealSuggestionChat')}>
        <Text style={styles.linkText}>Ask for a suggestion</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 8 },
  title: { fontSize: 22, fontWeight: '600', marginBottom: 8 },
  body: { fontSize: 15, textAlign: 'center', opacity: 0.7, marginBottom: 16 },
  link: { paddingVertical: 12, paddingHorizontal: 16, borderRadius: 8, backgroundColor: '#F1F5F1' },
  linkText: { fontSize: 16 },
});
