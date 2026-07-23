import type { ComponentProps } from 'react';
import type { Ionicons } from '@expo/vector-icons';

import type { BadgeId } from '../../../engine/gamification';

type IoniconName = ComponentProps<typeof Ionicons>['name'];

/** One glyph per MVP badge — kept here (not in `engine/gamification.ts`,
 * which stays pure/RN-free) since an icon choice is a UI concern, not
 * domain logic. Picked for thematic fit: flame for the tracking streak
 * (matches Papaya's own "streak-flame icon" role in the design guide's
 * color table), trophy/medal-family glyphs for the plan-completion and
 * safety badges. */
export const BADGE_ICONS: Record<BadgeId, IoniconName> = {
  first_week_planned: 'calendar',
  full_plate: 'restaurant',
  logged_in: 'checkmark-circle',
  seven_day_tracker: 'flame',
  cookbook_started: 'heart',
  recipe_collector: 'library',
  multi_condition_master: 'shield-checkmark',
};
