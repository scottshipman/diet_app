import { Model } from '@nozbe/watermelondb';
import { text, readonly, date } from '@nozbe/watermelondb/decorators';

/** A permanently-earned gamification badge (Phase 14) — presence-based, never un-earned. */
export default class EarnedBadge extends Model {
  static table = 'earned_badges';

  @text('badge_key') badgeKey: string;
  @readonly @date('created_at') createdAt: Date;
}
