import type { Database } from '@nozbe/watermelondb';
import { createDatabase } from './database';
import { getOrCreateDatabaseKey } from './databaseEncryptionKey';

/**
 * Single app-wide Database instance. Unset until `initDatabase()` resolves
 * (called once from App.tsx before RootNavigator mounts) -- every consumer
 * imports this as a named binding and reads it at call-time (inside an
 * effect/handler, never destructured into a module-top-level const), so
 * the live ES module binding picks up the real value once init finishes.
 * Can't be created eagerly at import time like before: the encryption key
 * now lives in the Keychain/Keystore behind expo-secure-store's
 * promise-only API, and the native SQLCipher `PRAGMA key` has to be set
 * synchronously as part of opening the connection.
 */
export let database: Database;

let initPromise: Promise<void> | null = null;

export function initDatabase(): Promise<void> {
  if (!initPromise) {
    initPromise = getOrCreateDatabaseKey().then((passphrase) => {
      database = createDatabase('dietapp', passphrase);
    });
  }
  return initPromise;
}

export * from './models';
