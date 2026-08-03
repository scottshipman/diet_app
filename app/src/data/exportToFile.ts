import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import type { Database } from '@nozbe/watermelondb';

import { buildLocalDataExport } from './exportData';
import { sweepStaleExportFiles } from './exportFileCleanup';

/**
 * Writes the full local-data export (see exportData.ts) to a cache file
 * and opens the native share sheet — the only way off-device the data can
 * go, since this app has no cloud storage of its own (per the
 * architecture's local-only stance). `Paths.cache`, not `Paths.document`:
 * this file only needs to exist long enough for the share sheet to read
 * it, not to persist across app launches. Sweeps any leftover export file
 * from a previous run first — see exportFileCleanup.ts for why cleanup
 * happens here and at startup rather than right after `shareAsync`.
 */
export async function exportLocalDataToFile(database: Database): Promise<void> {
  sweepStaleExportFiles();
  const data = await buildLocalDataExport(database);
  const file = new File(Paths.cache, `diet-app-export-${Date.now()}.json`);
  file.write(JSON.stringify(data, null, 2));

  const isAvailable = await Sharing.isAvailableAsync();
  if (!isAvailable) {
    throw new Error('Sharing is not available on this device');
  }
  await Sharing.shareAsync(file.uri, { mimeType: 'application/json', dialogTitle: 'Export your data' });
}
