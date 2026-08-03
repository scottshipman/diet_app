import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { initDatabase } from './src/data';
import { sweepStaleExportFiles } from './src/data/exportFileCleanup';
import RootNavigator from './src/navigation/RootNavigator';

// Catches export files left behind by a killed app or a share-sheet
// timing race (see exportFileCleanup.ts) — every cold start clears them.
sweepStaleExportFiles();

export default function App() {
  const [dbReady, setDbReady] = useState(false);

  useEffect(() => {
    initDatabase().then(() => setDbReady(true));
  }, []);

  if (!dbReady) {
    return (
      <SafeAreaProvider>
        <View style={styles.center}>
          <ActivityIndicator />
        </View>
      </SafeAreaProvider>
    );
  }

  return (
    <SafeAreaProvider>
      <RootNavigator />
      <StatusBar style="auto" />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FEFBE8' },
});
