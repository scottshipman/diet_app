import type { Database } from '@nozbe/watermelondb';

import { getFoodPreferences, type FoodPreferencesData } from './foodPreferences';
import { getAllFoodLogEntries, type FoodLogEntrySummary } from './foodLog';
import { getNotificationPreferences, type NotificationPreferencesData } from './notificationPreferences';
import { getUserConditionSelections, type UserConditionSelection } from './userConditions';
import { getUserSymptomEntries, type UserSymptomEntry } from './userSymptoms';
import { getHealthDataConsentStatus } from './healthDataConsent';

/**
 * Phase 10 — the app's only local-data-loss mitigation (PRD's own risk
 * table: "no cloud backup in v1... consider a local export/backup-to-file
 * feature"). Deliberately everything the app stores locally, not just the
 * acceptance criterion's own literal "conditions, symptoms, and tracker
 * history" — a backup that silently drops food/notification preferences
 * wouldn't actually restore a user's full setup, defeating the point.
 */
/** JSON-safe mirror of HealthDataConsentStatus — `grantedAt` as an ISO
 * string instead of a Date, same reasoning as `exportedAt` below. */
export interface HealthDataConsentExport {
  granted: boolean;
  consentVersion: string | null;
  grantedAt: string | null;
}

export interface LocalDataExport {
  contentVersion: 1;
  exportedAt: string;
  conditions: UserConditionSelection[];
  symptoms: UserSymptomEntry[];
  foodPreferences: FoodPreferencesData | null;
  notificationPreferences: NotificationPreferencesData | null;
  foodLog: FoodLogEntrySummary[];
  healthDataConsent: HealthDataConsentExport;
}

export async function buildLocalDataExport(database: Database): Promise<LocalDataExport> {
  const [conditions, symptoms, foodPreferences, notificationPreferences, foodLog, healthDataConsent] =
    await Promise.all([
      getUserConditionSelections(database),
      getUserSymptomEntries(database),
      getFoodPreferences(database),
      getNotificationPreferences(database),
      getAllFoodLogEntries(database),
      getHealthDataConsentStatus(database),
    ]);

  return {
    contentVersion: 1,
    exportedAt: new Date().toISOString(),
    conditions,
    symptoms,
    foodPreferences,
    notificationPreferences,
    foodLog,
    healthDataConsent: {
      granted: healthDataConsent.granted,
      consentVersion: healthDataConsent.consentVersion,
      grantedAt: healthDataConsent.grantedAt ? healthDataConsent.grantedAt.toISOString() : null,
    },
  };
}
