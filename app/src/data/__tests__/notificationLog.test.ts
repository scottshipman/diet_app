import { createDatabase } from '../database';
import { getTodaysSentCount, hasBeenSent, recordSent } from '../notificationLog';

describe('notification_log data layer', () => {
  it('starts with zero sent today and no dedupe keys recorded', async () => {
    const database = createDatabase();
    expect(await getTodaysSentCount(database)).toBe(0);
    expect(await hasBeenSent(database, 'badge_earned:logged_in')).toBe(false);
  });

  it('records a sent notification, countable and dedupe-checkable', async () => {
    const database = createDatabase();

    await recordSent(database, 'badge_earned', 'badge_earned:logged_in');

    expect(await getTodaysSentCount(database)).toBe(1);
    expect(await hasBeenSent(database, 'badge_earned:logged_in')).toBe(true);
    expect(await hasBeenSent(database, 'badge_earned:cookbook_started')).toBe(false);
  });

  it('counts multiple notifications sent today independently', async () => {
    const database = createDatabase();

    await recordSent(database, 'badge_earned', 'badge_earned:logged_in');
    await recordSent(database, 'drip_gap', 'drip_gap:2026-07-10:2');

    expect(await getTodaysSentCount(database)).toBe(2);
  });

  it('does not count a notification scheduled for a different day', async () => {
    const database = createDatabase();
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);

    await recordSent(database, 'weekly_reminder', 'weekly_reminder:2026-W28', yesterday);
    await recordSent(database, 'weekly_reminder', 'weekly_reminder:2026-W29', tomorrow);

    expect(await getTodaysSentCount(database)).toBe(0);
  });

  it('a future-scheduled sentAt still counts toward today if it lands today', async () => {
    const database = createDatabase();
    const laterToday = new Date();
    laterToday.setHours(23, 0, 0, 0);

    await recordSent(database, 'meal_check_in', 'meal_check_in:2026-07-24', laterToday);

    expect(await getTodaysSentCount(database)).toBe(1);
  });
});
