import type { Database } from '@nozbe/watermelondb';

import type HealthDataConsent from './models/HealthDataConsent';

/** Bump when the consent copy shown in HealthDataConsentForm materially
 * changes, so a past grant can be distinguished from consent to newer
 * wording (a real record, not just a boolean, is what makes this an
 * actual consent receipt rather than a checkbox that could mean anything
 * depending on when it was ticked).
 *
 * Bumped to '2' (2026-07-29): the "Who sees it" bullet's claim changed
 * from "No one. We never transmit or sell it" (inaccurate — see
 * HealthDataConsentForm.tsx's own doc comment) to disclosing that a
 * de-identified summary is sent for AI-generated explanations. A past
 * grant under version '1' agreed to a materially different (and wrong)
 * data-sharing claim than what's now shown. */
export const HEALTH_DATA_CONSENT_VERSION = '2';

export interface HealthDataConsentStatus {
  granted: boolean;
  consentVersion: string | null;
  /** When consent was last affirmatively granted — set on grant, left
   * untouched by a revoke (see the model's doc comment). */
  grantedAt: Date | null;
}

const NOT_GRANTED: HealthDataConsentStatus = { granted: false, consentVersion: null, grantedAt: null };

/** Washington MHMDA / Nevada SB 370 gate for the Conditions and Symptoms
 * screens (both collect "consumer health data") — see
 * HealthDataConsentGate, which is what actually calls this. */
export async function getHealthDataConsentStatus(database: Database): Promise<HealthDataConsentStatus> {
  const rows = await database.get<HealthDataConsent>('health_data_consent').query().fetch();
  const row = rows[0];
  if (!row) {
    return NOT_GRANTED;
  }
  return { granted: row.granted, consentVersion: row.consentVersion, grantedAt: row.grantedAt ?? null };
}

/** Upsert — this table holds at most one row (a consent-record singleton). */
export async function grantHealthDataConsent(database: Database): Promise<void> {
  await database.write(async () => {
    const rows = await database.get<HealthDataConsent>('health_data_consent').query().fetch();
    const [existing] = rows;
    const now = new Date();

    if (existing) {
      await existing.update((row) => {
        row.granted = true;
        row.consentVersion = HEALTH_DATA_CONSENT_VERSION;
        row.grantedAt = now;
      });
    } else {
      await database.get<HealthDataConsent>('health_data_consent').create((row) => {
        row.granted = true;
        row.consentVersion = HEALTH_DATA_CONSENT_VERSION;
        row.grantedAt = now;
      });
    }
  });
}

/** Per the owner's explicit decision: revoking re-locks the Conditions/
 * Symptoms screens (via HealthDataConsentGate) but does NOT delete any
 * already-collected user_conditions/user_symptoms rows — those were
 * lawfully collected under a consent that was valid at the time, and
 * condition-aware features elsewhere keep reading them until the user
 * re-consents. A no-op if consent was never granted (nothing to revoke). */
export async function revokeHealthDataConsent(database: Database): Promise<void> {
  await database.write(async () => {
    const rows = await database.get<HealthDataConsent>('health_data_consent').query().fetch();
    const [existing] = rows;
    if (existing) {
      await existing.update((row) => {
        row.granted = false;
      });
    }
  });
}
