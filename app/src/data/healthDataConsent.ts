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
 * data-sharing claim than what's now shown.
 *
 * Bumped to '3' (2026-08-03, security review finding): "de-identified"
 * was itself inaccurate — the condition name is sent verbatim, not
 * stripped. The bullet now discloses that no name/account ID is sent
 * (true — Convita collects neither) instead of claiming the health
 * content itself is anonymized. A past grant under version '2' agreed to
 * the "de-identified summary" claim, which is materially different from
 * what's now disclosed. */
export const HEALTH_DATA_CONSENT_VERSION = '3';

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
 * HealthDataConsentGate, which is what actually calls this.
 *
 * A grant recorded under a stale `consentVersion` (e.g. version '2', which
 * promised a "de-identified summary" that wasn't actually de-identified)
 * reports `granted: false` here even though the stored row still has
 * `granted: true` — that past affirmative action was consent to different,
 * since-corrected copy, not to what's shown today, so every gate/screen
 * that calls this re-prompts for a fresh grant automatically. */
export async function getHealthDataConsentStatus(database: Database): Promise<HealthDataConsentStatus> {
  const rows = await database.get<HealthDataConsent>('health_data_consent').query().fetch();
  const row = rows[0];
  if (!row) {
    return NOT_GRANTED;
  }
  const granted = row.granted && row.consentVersion === HEALTH_DATA_CONSENT_VERSION;
  return { granted, consentVersion: row.consentVersion, grantedAt: row.grantedAt ?? null };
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
