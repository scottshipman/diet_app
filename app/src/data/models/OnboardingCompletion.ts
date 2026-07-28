import { Model } from '@nozbe/watermelondb';
import { readonly, date } from '@nozbe/watermelondb/decorators';

/** Presence-based singleton (schema v11) — a row means the user has
 * reached the onboarding Summary screen and tapped Finish at least once,
 * regardless of whether any condition was ever selected. See
 * data/onboardingStatus.ts. */
export default class OnboardingCompletion extends Model {
  static table = 'onboarding_completion';

  @readonly @date('created_at') createdAt: Date;
}
