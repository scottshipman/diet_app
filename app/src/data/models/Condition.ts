import { Model } from '@nozbe/watermelondb';
import { field, text } from '@nozbe/watermelondb/decorators';

/** Local mirror of one entry from the bundled condition-rules JSON (src/content). */
export default class Condition extends Model {
  static table = 'conditions';

  @text('external_id') externalId: string;
  @text('name') name: string;
  @field('content_version') contentVersion: number;
}
