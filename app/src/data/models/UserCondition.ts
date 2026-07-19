import { Model } from '@nozbe/watermelondb';
import { field, text, date, readonly } from '@nozbe/watermelondb/decorators';

/** A condition the user has actually selected (max 5 active, per Phase 2). */
export default class UserCondition extends Model {
  static table = 'user_conditions';

  @text('condition_id') conditionId: string;
  @field('priority') priority: number;
  @text('notes') notes?: string;
  @readonly @date('created_at') createdAt: Date;
  @readonly @date('updated_at') updatedAt: Date;
}
