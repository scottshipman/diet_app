import { createDatabase } from '../database';
import {
  getHealthDataConsentStatus,
  grantHealthDataConsent,
  revokeHealthDataConsent,
  HEALTH_DATA_CONSENT_VERSION,
} from '../healthDataConsent';

describe('healthDataConsent', () => {
  it('is not granted when no row exists yet', async () => {
    const database = createDatabase();
    expect(await getHealthDataConsentStatus(database)).toEqual({
      granted: false,
      consentVersion: null,
      grantedAt: null,
    });
  });

  it('records a grant with the current consent version and a timestamp', async () => {
    const database = createDatabase();
    await grantHealthDataConsent(database);

    const status = await getHealthDataConsentStatus(database);
    expect(status.granted).toBe(true);
    expect(status.consentVersion).toBe(HEALTH_DATA_CONSENT_VERSION);
    expect(status.grantedAt).toBeInstanceOf(Date);
  });

  it('revoking flips granted to false but is a no-op if never granted', async () => {
    const database = createDatabase();
    await revokeHealthDataConsent(database);
    expect((await getHealthDataConsentStatus(database)).granted).toBe(false);
  });

  it('revoking after a grant flips granted to false while preserving grantedAt', async () => {
    const database = createDatabase();
    await grantHealthDataConsent(database);
    const { grantedAt: firstGrantedAt } = await getHealthDataConsentStatus(database);

    await revokeHealthDataConsent(database);

    const status = await getHealthDataConsentStatus(database);
    expect(status.granted).toBe(false);
    expect(status.grantedAt).toEqual(firstGrantedAt);
  });

  it('re-granting after a revoke sets granted back to true with a fresh timestamp', async () => {
    const database = createDatabase();
    await grantHealthDataConsent(database);
    await revokeHealthDataConsent(database);
    await grantHealthDataConsent(database);

    const status = await getHealthDataConsentStatus(database);
    expect(status.granted).toBe(true);
    expect(status.grantedAt).toBeInstanceOf(Date);
  });
});
