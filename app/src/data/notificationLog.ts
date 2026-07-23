import { Q } from '@nozbe/watermelondb';
import type { Database } from '@nozbe/watermelondb';

import type NotificationLog from './models/NotificationLog';
import { getTodayRange } from './foodLog';

/**
 * Count of notifications logged (i.e. scheduled) for delivery on `day` —
 * backs the owner-specified 2/day cap. Counts by *scheduled* fire time,
 * not delivery confirmation (see schema.ts's doc comment on
 * `notification_log`), so a notification prescheduled days ahead (the
 * plan-gap drip, or a weekly-reminder/meal-check-in later today) counts
 * against *that day's* cap the moment it's scheduled, not the day it was
 * computed on — required now that drip-gap notifications are prescheduled
 * as real future OS triggers rather than evaluated live each app open.
 */
export async function getSentCountForDay(database: Database, day: Date): Promise<number> {
  const { start, end } = getTodayRange(day);
  const rows = await database
    .get<NotificationLog>('notification_log')
    .query(Q.where('sent_at', Q.between(start.getTime(), end.getTime())))
    .fetch();
  return rows.length;
}

/** Convenience wrapper over {@link getSentCountForDay} for today specifically. */
export async function getTodaysSentCount(database: Database): Promise<number> {
  return getSentCountForDay(database, new Date());
}

/** Whether this exact notification instance has already been scheduled —
 * see `notificationScheduler.ts` for the `dedupeKey` shape per type. */
export async function hasBeenSent(database: Database, dedupeKey: string): Promise<boolean> {
  const rows = await database.get<NotificationLog>('notification_log').query(Q.where('dedupe_key', dedupeKey)).fetch();
  return rows.length > 0;
}

/** Records that a notification of `type` was scheduled for `sentAt` (defaults to now). */
export async function recordSent(
  database: Database,
  notificationType: string,
  dedupeKey: string,
  sentAt: Date = new Date()
): Promise<void> {
  await database.write(async () => {
    await database.get<NotificationLog>('notification_log').create((row) => {
      row.notificationType = notificationType;
      row.dedupeKey = dedupeKey;
      row.sentAt = sentAt;
    });
  });
}
