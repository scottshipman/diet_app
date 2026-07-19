import { StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/RootNavigator';

type Props = NativeStackScreenProps<RootStackParamList, 'RecipeDetail'>;

export default function RecipeDetailScreen({ route }: Props) {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>Recipe Detail</Text>
      <Text style={styles.body}>
        {route.params?.recipeId
          ? `Fit/caution/conflict evaluation for recipe "${route.params.recipeId}" lands in Phase 4.`
          : 'Fit/caution/conflict evaluation lands in Phase 4.'}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  title: { fontSize: 22, fontWeight: '600', marginBottom: 8 },
  body: { fontSize: 15, textAlign: 'center', opacity: 0.7 },
});
