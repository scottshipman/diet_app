import { Model } from '@nozbe/watermelondb';
import { field, text, date, readonly } from '@nozbe/watermelondb/decorators';

/** Singleton row (schema v9) — at most one, per user. `grantedAt` is only
 * set/updated on an actual grant (see data/healthDataConsent.ts) so it
 * survives a revoke as a true "last granted" timestamp, independent of
 * `updatedAt`. */
export default class HealthDataConsent extends Model {
  static table = 'health_data_consent';

  @field('granted') granted: boolean;
  @text('consent_version') consentVersion: string;
  @date('granted_at') grantedAt?: Date;
  @readonly @date('created_at') createdAt: Date;
  @readonly @date('updated_at') updatedAt: Date;
}
