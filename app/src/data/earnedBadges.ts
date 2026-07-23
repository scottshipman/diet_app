import { Q } from '@nozbe/watermelondb';
import type { Database } from '@nozbe/watermelondb';

import type EarnedBadge from './models/EarnedBadge';

export interface EarnedBadgeEntry {
  badgeKey: string;
  earnedAt: Date;
}

/** Every earned badge, with the date it was earned (for the Progress
 * tab's badge case). See `getEarnedBadgeKeys` for just the id set. */
export async function getEarnedBadges(database: Database): Promise<EarnedBadgeEntry[]> {
  const rows = await database.get<EarnedBadge>('earned_badges').query().fetch();
  return rows.map((row) => ({ badgeKey: row.badgeKey, earnedAt: row.createdAt }));
}

/** The full set of badge keys currently earned. */
export async function getEarnedBadgeKeys(database: Database): Promise<Set<string>> {
  const rows = await database.get<EarnedBadge>('earned_badges').query().fetch();
  return new Set(rows.map((row) => row.badgeKey));
}

/**
 * Records a badge as earned — idempotent (awarding an already-earned badge
 * is a no-op, not a duplicate row). There is no "un-award": badges are
 * permanent once earned (Phase 14), so this module has no delete function.
 */
export async function awardBadge(database: Database, badgeKey: string): Promise<void> {
  await database.write(async () => {
    const existing = await database.get<EarnedBadge>('earned_badges').query(Q.where('badge_key', badgeKey)).fetch();
    if (existing.length === 0) {
      await database.get<EarnedBadge>('earned_badges').create((row) => {
        row.badgeKey = badgeKey;
      });
    }
  });
}
