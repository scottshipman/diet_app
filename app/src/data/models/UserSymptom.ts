import { Model } from '@nozbe/watermelondb';
import { field, text, date, readonly } from '@nozbe/watermelondb/decorators';

/** One logged symptom occurrence (severity/frequency/notes captured in Phase 2). */
export default class UserSymptom extends Model {
  static table = 'user_symptoms';

  @text('symptom_id') symptomId: string;
  @field('severity') severity: number;
  @text('frequency') frequency: string;
  @text('notes') notes?: string;
  @date('logged_at') loggedAt: Date;
  @readonly @date('created_at') createdAt: Date;
  @readonly @date('updated_at') updatedAt: Date;
}
