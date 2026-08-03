import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import './src/data';
import { sweepStaleExportFiles } from './src/data/exportFileCleanup';
import RootNavigator from './src/navigation/RootNavigator';

// Catches export files left behind by a killed app or a share-sheet
// timing race (see exportFileCleanup.ts) — every cold start clears them.
sweepStaleExportFiles();

export default function App() {
  return (
    <SafeAreaProvider>
      <RootNavigator />
      <StatusBar style="auto" />
    </SafeAreaProvider>
  );
}
