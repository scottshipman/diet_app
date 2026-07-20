import type { Database } from '@nozbe/watermelondb';

import type NotificationPreferences from './models/NotificationPreferences';

export type WeeklyReminderDay =
  | 'sunday'
  | 'monday'
  | 'tuesday'
  | 'wednesday'
  | 'thursday'
  | 'friday'
  | 'saturday';

export type MealCheckInGranularity = 'digest' | 'per_meal';

export interface NotificationPreferencesData {
  /** No hardcoded default, per the design guide's explicit instruction —
   * both are required onboarding choices, not pre-filled. */
  weeklyReminderDay: WeeklyReminderDay;
  /** 24-hour "HH:mm", e.g. "18:00". */
  weeklyReminderTime: string;
  mealCheckInsEnabled: boolean;
  mealCheckInGranularity: MealCheckInGranularity;
}

/** null until the user has completed the notification-preferences step — there's no default row. */
export async function getNotificationPreferences(database: Database): Promise<NotificationPreferencesData | null> {
  const rows = await database.get<NotificationPreferences>('notification_preferences').query().fetch();
  const row = rows[0];
  if (!row) {
    return null;
  }
  return {
    weeklyReminderDay: row.weeklyReminderDay as WeeklyReminderDay,
    weeklyReminderTime: row.weeklyReminderTime,
    mealCheckInsEnabled: row.mealCheckInsEnabled,
    mealCheckInGranularity: row.mealCheckInGranularity as MealCheckInGranularity,
  };
}

/** Upsert — this table holds at most one row (a preferences singleton). */
export async function saveNotificationPreferences(
  database: Database,
  prefs: NotificationPreferencesData
): Promise<void> {
  await database.write(async () => {
    const rows = await database.get<NotificationPreferences>('notification_preferences').query().fetch();
    const [existing] = rows;

    if (existing) {
      await existing.update((row) => {
        row.weeklyReminderDay = prefs.weeklyReminderDay;
        row.weeklyReminderTime = prefs.weeklyReminderTime;
        row.mealCheckInsEnabled = prefs.mealCheckInsEnabled;
        row.mealCheckInGranularity = prefs.mealCheckInGranularity;
      });
    } else {
      await database.get<NotificationPreferences>('notification_preferences').create((row) => {
        row.weeklyReminderDay = prefs.weeklyReminderDay;
        row.weeklyReminderTime = prefs.weeklyReminderTime;
        row.mealCheckInsEnabled = prefs.mealCheckInsEnabled;
        row.mealCheckInGranularity = prefs.mealCheckInGranularity;
      });
    }
  });
}
