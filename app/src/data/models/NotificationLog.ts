import { Model } from '@nozbe/watermelondb';
import { text, date } from '@nozbe/watermelondb/decorators';

/** One locally-scheduled notification — backs the 2/day cap and per-instance
 * dedup (see schema.ts's doc comment). `sentAt` is writable (the scheduled
 * fire time, which may be in the future), not an auto-managed `createdAt`. */
export default class NotificationLog extends Model {
  static table = 'notification_log';

  @text('notification_type') notificationType: string;
  @text('dedupe_key') dedupeKey: string;
  @date('sent_at') sentAt: Date;
}
