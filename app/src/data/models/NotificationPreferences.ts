import { Model } from '@nozbe/watermelondb';
import { field, text, date, readonly } from '@nozbe/watermelondb/decorators';

/** Singleton row (Phase 2, schema v2) — at most one, per user. */
export default class NotificationPreferences extends Model {
  static table = 'notification_preferences';

  @text('weekly_reminder_day') weeklyReminderDay: string;
  @text('weekly_reminder_time') weeklyReminderTime: string;
  @field('meal_check_ins_enabled') mealCheckInsEnabled: boolean;
  @text('meal_check_in_granularity') mealCheckInGranularity: string;
  @readonly @date('created_at') createdAt: Date;
  @readonly @date('updated_at') updatedAt: Date;
}
