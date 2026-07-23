import { createDatabase } from '../database';
import {
  getNotificationPreferences,
  getNotificationPreferencesCreatedAt,
  saveNotificationPreferences,
} from '../notificationPreferences';
import type NotificationPreferences from '../models/NotificationPreferences';

describe('notificationPreferences', () => {
  it('returns null when no preferences have been saved (no default row)', async () => {
    const database = createDatabase();
    expect(await getNotificationPreferences(database)).toBeNull();
  });

  it('getNotificationPreferencesCreatedAt returns null before any save, and the row date after', async () => {
    const database = createDatabase();
    expect(await getNotificationPreferencesCreatedAt(database)).toBeNull();

    await saveNotificationPreferences(database, {
      weeklyReminderDay: 'sunday',
      weeklyReminderTime: '18:00',
      mealCheckInsEnabled: true,
      mealCheckInGranularity: 'digest',
    });

    expect(await getNotificationPreferencesCreatedAt(database)).toBeInstanceOf(Date);
  });

  it('saves preferences and reads them back', async () => {
    const database = createDatabase();

    await saveNotificationPreferences(database, {
      weeklyReminderDay: 'sunday',
      weeklyReminderTime: '18:00',
      mealCheckInsEnabled: true,
      mealCheckInGranularity: 'digest',
    });

    expect(await getNotificationPreferences(database)).toEqual({
      weeklyReminderDay: 'sunday',
      weeklyReminderTime: '18:00',
      mealCheckInsEnabled: true,
      mealCheckInGranularity: 'digest',
    });
  });

  it('updates the existing row in place on a second save, rather than creating a second row', async () => {
    const database = createDatabase();

    await saveNotificationPreferences(database, {
      weeklyReminderDay: 'sunday',
      weeklyReminderTime: '18:00',
      mealCheckInsEnabled: false,
      mealCheckInGranularity: 'digest',
    });
    await saveNotificationPreferences(database, {
      weeklyReminderDay: 'wednesday',
      weeklyReminderTime: '09:00',
      mealCheckInsEnabled: true,
      mealCheckInGranularity: 'per_meal',
    });

    const rows = await database.get<NotificationPreferences>('notification_preferences').query().fetch();
    expect(rows).toHaveLength(1);

    expect(await getNotificationPreferences(database)).toEqual({
      weeklyReminderDay: 'wednesday',
      weeklyReminderTime: '09:00',
      mealCheckInsEnabled: true,
      mealCheckInGranularity: 'per_meal',
    });
  });
});
