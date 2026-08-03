import * as SecureStore from 'expo-secure-store';
import * as Crypto from 'expo-crypto';

const KEY_NAME = 'watermelondb-encryption-key';

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * A passphrase generated once per install and stored in the Keychain
 * (iOS) / Keystore (Android) via expo-secure-store -- never sent
 * anywhere, never derived from anything user-visible. Lost if the
 * Keychain/Keystore entry is cleared (e.g. app data wipe), which makes
 * the encrypted database permanently unreadable -- same failure mode as
 * losing the device passcode that protects the Keychain itself.
 */
export async function getOrCreateDatabaseKey(): Promise<string> {
  const existing = await SecureStore.getItemAsync(KEY_NAME);
  if (existing) {
    return existing;
  }
  const key = toHex(await Crypto.getRandomBytesAsync(32));
  await SecureStore.setItemAsync(KEY_NAME, key);
  return key;
}
