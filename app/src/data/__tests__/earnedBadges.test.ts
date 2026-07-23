import { createDatabase } from '../database';
import { awardBadge, getEarnedBadgeKeys, getEarnedBadges } from '../earnedBadges';

describe('earned_badges data layer', () => {
  it('returns an empty set/list when nothing is earned', async () => {
    const database = createDatabase();
    expect(await getEarnedBadgeKeys(database)).toEqual(new Set());
    expect(await getEarnedBadges(database)).toEqual([]);
  });

  it('awards a badge and reads it back, with an earned date', async () => {
    const database = createDatabase();

    await awardBadge(database, 'logged_in');

    expect(await getEarnedBadgeKeys(database)).toEqual(new Set(['logged_in']));
    const entries = await getEarnedBadges(database);
    expect(entries).toHaveLength(1);
    expect(entries[0].badgeKey).toBe('logged_in');
    expect(entries[0].earnedAt).toBeInstanceOf(Date);
  });

  it('awarding an already-earned badge is a no-op, not a duplicate row', async () => {
    const database = createDatabase();

    await awardBadge(database, 'logged_in');
    await awardBadge(database, 'logged_in');

    const entries = await getEarnedBadges(database);
    expect(entries).toHaveLength(1);
  });

  it('tracks multiple earned badges independently, permanently (no un-award function exists)', async () => {
    const database = createDatabase();

    await awardBadge(database, 'logged_in');
    await awardBadge(database, 'cookbook_started');

    expect(await getEarnedBadgeKeys(database)).toEqual(new Set(['logged_in', 'cookbook_started']));
  });
});
