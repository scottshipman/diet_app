import {
  BADGE_DEFINITIONS,
  computeDailyTrackingStreak,
  computeFullyPlannedWeekKeys,
  computeLevel,
  computeWeeklyFullPlanStreak,
  computeXpTotal,
  evaluateBadgeEligibility,
  findNearestBadgeProgress,
  getWeekKey,
  groupPlannedEntriesByWeek,
  isWeekFullyPlanned,
  type BadgeId,
  type PlannedSlotEntry,
} from '../gamification';

const MEAL_SLOTS = ['breakfast', 'lunch', 'dinner', 'snack'];

function toDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Builds a fully-planned week's 28 entries, anchored at `mondayDate`. */
function buildFullWeek(mondayDate: Date): PlannedSlotEntry[] {
  const entries: PlannedSlotEntry[] = [];
  for (let dayOffset = 0; dayOffset < 7; dayOffset += 1) {
    const date = new Date(mondayDate.getFullYear(), mondayDate.getMonth(), mondayDate.getDate() + dayOffset);
    const dateKey = toDateKey(date);
    for (const slot of MEAL_SLOTS) {
      entries.push({ plannedDate: dateKey, mealSlot: slot });
    }
  }
  return entries;
}

describe('computeDailyTrackingStreak', () => {
  const now = new Date(2026, 6, 23); // a fixed "today"

  function daysAgo(n: number): Date {
    return new Date(now.getFullYear(), now.getMonth(), now.getDate() - n);
  }

  it('returns 0 when nothing has been logged', () => {
    expect(computeDailyTrackingStreak([], now)).toBe(0);
  });

  it('counts today as day 1 when logged', () => {
    expect(computeDailyTrackingStreak([daysAgo(0)], now)).toBe(1);
  });

  it('counts consecutive days ending today', () => {
    expect(computeDailyTrackingStreak([daysAgo(0), daysAgo(1), daysAgo(2)], now)).toBe(3);
  });

  it('does not break the streak just because today has not been logged yet', () => {
    expect(computeDailyTrackingStreak([daysAgo(1), daysAgo(2)], now)).toBe(2);
  });

  it('tolerates 1 gap day within the most recent 30 days without breaking the streak (streak-freeze)', () => {
    // present: today, yesterday, [gap at 2 days ago], 3 and 4 days ago
    const dates = [daysAgo(0), daysAgo(1), daysAgo(3), daysAgo(4)];
    expect(computeDailyTrackingStreak(dates, now)).toBe(4);
  });

  it('stops the streak at a second gap', () => {
    // present: today, [gap], 2 days ago, [gap] -> stops here
    const dates = [daysAgo(0), daysAgo(2), daysAgo(4)];
    expect(computeDailyTrackingStreak(dates, now)).toBe(2);
  });

  it('does not tolerate a gap once it falls outside the most recent 30 days', () => {
    // Present every day from today back through 35 days ago, except day 32
    // (outside the 30-day freeze window) — the streak should stop there.
    const dates: Date[] = [];
    for (let i = 0; i <= 35; i += 1) {
      if (i !== 32) {
        dates.push(daysAgo(i));
      }
    }
    expect(computeDailyTrackingStreak(dates, now)).toBe(32);
  });
});

describe('getWeekKey / isWeekFullyPlanned / groupPlannedEntriesByWeek', () => {
  it('returns the same key for every day within the same Mon-Sun week', () => {
    const monday = new Date(2026, 6, 20); // a Monday
    const sunday = new Date(2026, 6, 26);
    expect(getWeekKey(monday)).toBe(getWeekKey(sunday));
  });

  it('returns different keys for adjacent weeks', () => {
    const thisMonday = new Date(2026, 6, 20);
    const nextMonday = new Date(2026, 6, 27);
    expect(getWeekKey(thisMonday)).not.toBe(getWeekKey(nextMonday));
  });

  it('a week with all 28 slots filled is fully planned', () => {
    const entries = buildFullWeek(new Date(2026, 6, 20));
    expect(isWeekFullyPlanned(entries)).toBe(true);
  });

  it('a week missing even one slot is not fully planned', () => {
    const entries = buildFullWeek(new Date(2026, 6, 20)).slice(0, 27);
    expect(isWeekFullyPlanned(entries)).toBe(false);
  });

  it('groups entries by their Monday-anchored week key', () => {
    const week1 = buildFullWeek(new Date(2026, 6, 20));
    const week2 = buildFullWeek(new Date(2026, 6, 27));
    const grouped = groupPlannedEntriesByWeek([...week1, ...week2]);
    expect(grouped.size).toBe(2);
  });

  it('computeFullyPlannedWeekKeys returns only the fully-planned weeks', () => {
    const fullWeek = buildFullWeek(new Date(2026, 6, 20));
    const partialWeek = buildFullWeek(new Date(2026, 6, 27)).slice(0, 10);
    const keys = computeFullyPlannedWeekKeys([...fullWeek, ...partialWeek]);
    expect(keys.size).toBe(1);
    expect(keys.has(getWeekKey(new Date(2026, 6, 20)))).toBe(true);
  });
});

describe('computeWeeklyFullPlanStreak', () => {
  // Anchor "now" inside the same week as the most recent fully-planned week.
  const thisMonday = new Date(2026, 6, 20);
  const now = new Date(2026, 6, 23);

  function mondayWeeksAgo(n: number): Date {
    return new Date(thisMonday.getFullYear(), thisMonday.getMonth(), thisMonday.getDate() - n * 7);
  }

  it('returns 0 when no weeks are fully planned', () => {
    expect(computeWeeklyFullPlanStreak(new Set(), now)).toBe(0);
  });

  it('counts consecutive fully-planned weeks ending with the current week', () => {
    const keys = new Set([getWeekKey(mondayWeeksAgo(0)), getWeekKey(mondayWeeksAgo(1)), getWeekKey(mondayWeeksAgo(2))]);
    expect(computeWeeklyFullPlanStreak(keys, now)).toBe(3);
  });

  it('does not break the streak just because the current (in-progress) week is not fully planned yet', () => {
    const keys = new Set([getWeekKey(mondayWeeksAgo(1)), getWeekKey(mondayWeeksAgo(2))]);
    expect(computeWeeklyFullPlanStreak(keys, now)).toBe(2);
  });

  it('tolerates 1 gap week within the freeze window', () => {
    // fully planned: this week, last week, [gap 2 weeks ago], 3 weeks ago
    const keys = new Set([getWeekKey(mondayWeeksAgo(0)), getWeekKey(mondayWeeksAgo(1)), getWeekKey(mondayWeeksAgo(3))]);
    expect(computeWeeklyFullPlanStreak(keys, now)).toBe(3);
  });
});

describe('computeXpTotal', () => {
  it('sums plan/log/week XP with no streak milestones or badges', () => {
    const xp = computeXpTotal({
      plannedSlotCount: 2,
      loggedMealCount: 3,
      fullyPlannedWeekCount: 1,
      dailyTrackingStreak: 1,
      weeklyFullPlanStreak: 0,
      earnedBadgeCount: 0,
    });
    // 2*10 + 3*10 + 1*25 = 75
    expect(xp).toBe(75);
  });

  it('adds streak-milestone XP every 7 days of daily streak and every 4 weeks of weekly-plan streak', () => {
    const xp = computeXpTotal({
      plannedSlotCount: 0,
      loggedMealCount: 0,
      fullyPlannedWeekCount: 0,
      dailyTrackingStreak: 14, // 2 milestones
      weeklyFullPlanStreak: 4, // 1 milestone
      earnedBadgeCount: 0,
    });
    // (2 + 1) * 25 = 75
    expect(xp).toBe(75);
  });

  it('adds badge XP', () => {
    const xp = computeXpTotal({
      plannedSlotCount: 0,
      loggedMealCount: 0,
      fullyPlannedWeekCount: 0,
      dailyTrackingStreak: 0,
      weeklyFullPlanStreak: 0,
      earnedBadgeCount: 2,
    });
    expect(xp).toBe(100);
  });
});

describe('computeLevel', () => {
  it('starts at level 1 with 0 XP', () => {
    expect(computeLevel(0)).toEqual({ level: 1, xpIntoLevel: 0, xpForNextLevel: 100 });
  });

  it('reaches level 2 at exactly 100 XP', () => {
    expect(computeLevel(100)).toEqual({ level: 2, xpIntoLevel: 0, xpForNextLevel: 200 });
  });

  it('reaches level 3 at exactly 300 XP (100 + 200)', () => {
    expect(computeLevel(300)).toEqual({ level: 3, xpIntoLevel: 0, xpForNextLevel: 300 });
  });

  it('reports partial progress into the current level', () => {
    expect(computeLevel(150)).toEqual({ level: 2, xpIntoLevel: 50, xpForNextLevel: 200 });
  });
});

describe('evaluateBadgeEligibility', () => {
  it('returns no badges when nothing has been done', () => {
    const eligible = evaluateBadgeEligibility(
      {
        fullyPlannedWeekCount: 0,
        hasLoggedAnyMeal: false,
        dailyTrackingStreak: 0,
        hasFavoritedAnyRecipe: false,
        favoritedRecipeCount: 0,
        multiConditionMasterAchieved: false,
      },
      new Set()
    );
    expect(eligible).toEqual([]);
  });

  it('returns every newly-met badge', () => {
    const eligible = evaluateBadgeEligibility(
      {
        fullyPlannedWeekCount: 4,
        hasLoggedAnyMeal: true,
        dailyTrackingStreak: 7,
        hasFavoritedAnyRecipe: true,
        favoritedRecipeCount: 25,
        multiConditionMasterAchieved: true,
      },
      new Set()
    );
    expect(new Set(eligible)).toEqual(new Set(BADGE_DEFINITIONS.map((d) => d.id)));
  });

  it('excludes badges already in alreadyEarned even if still met', () => {
    const alreadyEarned = new Set<BadgeId>(['logged_in']);
    const eligible = evaluateBadgeEligibility(
      {
        fullyPlannedWeekCount: 0,
        hasLoggedAnyMeal: true,
        dailyTrackingStreak: 0,
        hasFavoritedAnyRecipe: false,
        favoritedRecipeCount: 0,
        multiConditionMasterAchieved: false,
      },
      alreadyEarned
    );
    expect(eligible).toEqual([]);
  });

  it('first_week_planned requires only 1 fully-planned week; full_plate requires 4', () => {
    const eligible = evaluateBadgeEligibility(
      {
        fullyPlannedWeekCount: 1,
        hasLoggedAnyMeal: false,
        dailyTrackingStreak: 0,
        hasFavoritedAnyRecipe: false,
        favoritedRecipeCount: 0,
        multiConditionMasterAchieved: false,
      },
      new Set()
    );
    expect(eligible).toEqual(['first_week_planned']);
  });
});

describe('findNearestBadgeProgress', () => {
  it('returns null when nothing has any progress yet', () => {
    const progress = findNearestBadgeProgress(
      { fullyPlannedWeekCount: 0, dailyTrackingStreak: 0, favoritedRecipeCount: 0 },
      new Set()
    );
    expect(progress).toBeNull();
  });

  it('returns the closest in-progress count-based badge', () => {
    const progress = findNearestBadgeProgress(
      { fullyPlannedWeekCount: 1, dailyTrackingStreak: 6, favoritedRecipeCount: 20 },
      new Set()
    );
    // seven_day_tracker: 1 remaining; recipe_collector: 5 remaining; full_plate: 3 remaining
    expect(progress).toEqual({ badgeId: 'seven_day_tracker', remaining: 1 });
  });

  it('excludes a badge that is already earned even if it has "progress"', () => {
    const progress = findNearestBadgeProgress(
      { fullyPlannedWeekCount: 0, dailyTrackingStreak: 6, favoritedRecipeCount: 0 },
      new Set<BadgeId>(['seven_day_tracker'])
    );
    expect(progress).toBeNull();
  });

  it('excludes a badge that is already fully met but not yet persisted as earned (current >= target)', () => {
    const progress = findNearestBadgeProgress(
      { fullyPlannedWeekCount: 0, dailyTrackingStreak: 7, favoritedRecipeCount: 0 },
      new Set()
    );
    expect(progress).toBeNull();
  });
});
