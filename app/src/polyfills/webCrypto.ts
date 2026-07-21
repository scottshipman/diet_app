import * as Crypto from 'expo-crypto';

/**
 * React Native/Hermes has no built-in WebCrypto `getRandomValues` — the AWS
 * SDK v3 packages used for the Cognito unauthenticated-identity + SigV4
 * signing flow (Phase 6) expect one to exist on `global.crypto`. `expo-crypto`
 * ships the underlying secure-random implementation but as its own API
 * surface (`Crypto.getRandomValues`), not a global polyfill — this file is
 * the polyfill, imported first (before any AWS SDK import) from index.ts.
 */
const globalWithCrypto = global as { crypto?: { getRandomValues?: unknown } };

if (!globalWithCrypto.crypto?.getRandomValues) {
  globalWithCrypto.crypto = {
    ...globalWithCrypto.crypto,
    getRandomValues: Crypto.getRandomValues,
  };
}
