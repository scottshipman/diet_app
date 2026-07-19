import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/RootNavigator';

type Props = NativeStackScreenProps<RootStackParamList, 'Home'>;

export default function HomeTrackerScreen({ navigation }: Props) {
  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>Home / Tracker</Text>
      <Text style={styles.body}>Running summary panel and food logging land in Phase 5.</Text>

      <Text style={styles.sectionLabel}>Navigation shell — Phase 1</Text>
      <Pressable style={styles.link} onPress={() => navigation.navigate('Onboarding')}>
        <Text style={styles.linkText}>Onboarding</Text>
      </Pressable>
      <Pressable style={styles.link} onPress={() => navigation.navigate('Conditions')}>
        <Text style={styles.linkText}>Conditions</Text>
      </Pressable>
      <Pressable style={styles.link} onPress={() => navigation.navigate('Symptoms')}>
        <Text style={styles.linkText}>Symptoms</Text>
      </Pressable>
      <Pressable style={styles.link} onPress={() => navigation.navigate('Recipes')}>
        <Text style={styles.linkText}>Recipes</Text>
      </Pressable>
      <Pressable
        style={styles.link}
        onPress={() => navigation.navigate('RecipeDetail', { recipeId: 'sample-recipe' })}
      >
        <Text style={styles.linkText}>Recipe Detail (sample)</Text>
      </Pressable>
      <Pressable style={styles.link} onPress={() => navigation.navigate('Settings')}>
        <Text style={styles.linkText}>Settings</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, alignItems: 'stretch', justifyContent: 'flex-start', padding: 24, gap: 8 },
  title: { fontSize: 22, fontWeight: '600', marginBottom: 8, textAlign: 'center' },
  body: { fontSize: 15, textAlign: 'center', opacity: 0.7, marginBottom: 16 },
  sectionLabel: { fontSize: 13, fontWeight: '600', opacity: 0.5, marginBottom: 4, textTransform: 'uppercase' },
  link: {
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 8,
    backgroundColor: '#F1F5F1',
  },
  linkText: { fontSize: 16 },
});
