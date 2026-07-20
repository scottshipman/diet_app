import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';
import type { MainTabScreenProps } from '../../../navigation/types';

type Props = MainTabScreenProps<'Planner'>;

export default function PlannerScreen({ navigation }: Props) {
  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>Planner</Text>
      <Text style={styles.body}>The 7-day x 4-slot weekly grid lands in a later phase.</Text>
      <Pressable
        style={styles.link}
        onPress={() => navigation.navigate('RecipeDetail', { recipeId: 'grilled-salmon-quinoa-bowl' })}
      >
        <Text style={styles.linkText}>View sample recipe detail</Text>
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
