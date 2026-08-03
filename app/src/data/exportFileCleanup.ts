import { Directory, File, Paths } from 'expo-file-system';

/** Filename prefixes used by every screen that writes a PII export to
 * `Paths.cache` for the share sheet (exportToFile.ts, HsaFsaLetterScreen) —
 * kept in one place so a sweep never has to know about a new export
 * screen's naming convention separately. */
const EXPORT_FILE_PREFIXES = ['diet-app-export-', 'hsa-fsa-letter-of-medical-necessity-'];

/**
 * Deletes any leftover export files sitting in the cache directory.
 *
 * These files carry full plaintext PII (conditions, symptoms, food log,
 * consent record / condition names) and are written only so the native
 * share sheet has something to read — `Sharing.shareAsync`'s promise
 * doesn't reliably signal "the receiving app is done reading the file" on
 * every platform (Android's share intent can resolve once the chooser is
 * presented, before the target app has actually opened the file), so
 * deleting immediately after the share call returns risks deleting out
 * from under an in-flight share. Sweeping on the next natural entry point
 * instead (app startup, and before writing a new export) avoids that race
 * while still bounding how long a plaintext PII file sits in an
 * unencrypted, less-protected location than the app's own database.
 */
export function sweepStaleExportFiles(): void {
  let entries: (Directory | File)[];
  try {
    entries = new Directory(Paths.cache).list();
  } catch {
    return;
  }
  for (const entry of entries) {
    if (entry instanceof File && EXPORT_FILE_PREFIXES.some((prefix) => entry.name.startsWith(prefix))) {
      try {
        entry.delete();
      } catch {
        // best-effort cleanup — a locked/already-deleted file isn't fatal
      }
    }
  }
}
