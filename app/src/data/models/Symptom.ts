import { Model } from '@nozbe/watermelondb';
import { field, text } from '@nozbe/watermelondb/decorators';

/** Local mirror of one entry from the bundled symptom-nutrient JSON (src/content). */
export default class Symptom extends Model {
  static table = 'symptoms';

  @text('external_id') externalId: string;
  @text('name') name: string;
  @field('content_version') contentVersion: number;
}
