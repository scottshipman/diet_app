import { Model } from '@nozbe/watermelondb';
import { text, date, readonly } from '@nozbe/watermelondb/decorators';

/** One currently-logged symptom. Originally also carried severity/
 * frequency/notes (Phase 2); removed in schema v10 (2026-07-24) once a
 * full-repo trace confirmed none of the three ever fed any calculation —
 * see app/README.md "Symptom simplification notes". */
export default class UserSymptom extends Model {
  static table = 'user_symptoms';

  @text('symptom_id') symptomId: string;
  @date('logged_at') loggedAt: Date;
  @readonly @date('created_at') createdAt: Date;
  @readonly @date('updated_at') updatedAt: Date;
}
