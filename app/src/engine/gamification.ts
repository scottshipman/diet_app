/**
 * Phase 14: pure gamification calculations — no `Database` param, plain
 * data in/out, same convention as `aggregate.ts`/`symptomCorrelation.ts`.
 * Streaks/XP/level are always computed live from this data (never
 * stored); badges are the one exception, persisted in `earned_badges`
 * because they must stay earned even after the streak/count that earned
 * them later drops — this module only decides *which* badges are newly
 * eligible, the caller (`domains/gamification/gamificationSnapshot.ts`)
 * is responsible for persisting them.
 */

export type BadgeId =
  | 'first_week_planned'
  | 'full_plate'
  | 'logged_in'
  | 'seven_day_tracker'
  | 'cookbook_started'
  | 'recipe_collector'
  | 'multi_condition_master';

export interface BadgeDefinition {
  id: BadgeId;
  name: string;
  description: string;
}

/** The 7 MVP badges (design guide §3's non-condition-specific set).
 * Condition-specific badges (e.g. "Sodium Savvy") are explicitly out of
 * scope for this phase — deferred alongside the RD-reviewed
 * condition-rules expansion the design guide itself ties them to. */
export const BADGE_DEFINITIONS: BadgeDefinition[] = [
  { id: 'first_week_planned', name: 'First Week Planned', description: 'Filled all 28 slots in a week for the first time.' },
  { id: 'full_plate', name: 'Full Plate', description: 'Fully planned 4 weeks (not necessarily consecutive).' },
  { id: 'logged_in', name: 'Logged In', description: 'Logged your first tracked meal.' },
  { id: 'seven_day_tracker', name: '7-Day Tracker', description: '7 consecutive days with at least one tracked meal.' },
  { id: 'cookbook_started', name: 'Cookbook Started', description: 'Favorited your first recipe.' },
  { id: 'recipe_collector', name: 'Recipe Collector', description: 'Favorited 25 recipes.' },
  {
    id: 'multi_condition_master',
    name: 'Multi-Condition Master',
    description: 'Fully planned a week with 3+ active conditions and zero unresolved conflicts.',
  },
];

const GAP_TOLERANCE_WINDOW_DAYS = 30;
const WEEKLY_GAP_TOLERANCE_WEEKS = 4; // ~30 days at week granularity
const MAX_GAPS_TOLERATED = 1;
const MAX_STREAK_SCAN_DAYS = 3650; // 10-year safety cap against a runaway loop
const MAX_STREAK_SCAN_WEEKS = 520;

function toDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function fromDateKey(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

/**
 * Consecutive-day count ending today, tolerating up to 1 gap day within
 * the most recent 30 days before the count stops — the streak-freeze
 * mechanic, implemented as built-in tolerance rather than a spendable
 * inventory item (Phase 14's decision). Today isn't treated as a break if
 * it simply hasn't happened yet: if there's no entry for today, the walk
 * starts from yesterday instead.
 *
 * Takes raw `Date`s (e.g. `food_log.loggedAt` timestamps) rather than
 * pre-formatted date-key strings, so callers can't accidentally pass keys
 * in a different format than this function's own internal `toDateKey`.
 */
export function computeDailyTrackingStreak(loggedDates: Date[], now: Date = new Date()): number {
  const loggedDateKeys = new Set(loggedDates.map(toDateKey));
  let cursor = loggedDateKeys.has(toDateKey(now)) ? now : addDays(now, -1);

  let streak = 0;
  let gapsUsed = 0;
  for (let daysScanned = 0; daysScanned < MAX_STREAK_SCAN_DAYS; daysScanned += 1) {
    const key = toDateKey(cursor);
    if (loggedDateKeys.has(key)) {
      streak += 1;
    } else if (daysScanned < GAP_TOLERANCE_WINDOW_DAYS && gapsUsed < MAX_GAPS_TOLERATED) {
      gapsUsed += 1;
    } else {
      break;
    }
    cursor = addDays(cursor, -1);
  }
  return streak;
}

/** The Monday-date key of the calendar week containing `date` — used only
 * to bucket `planned_meals` history into stable weeks for badge/streak
 * counting. Distinct from (and unrelated to) the Planner grid's own
 * rolling "today + 6 days forward" *display* window (`getPlannerWeekDates`
 * in `data/plannedMeals.ts`), which has no stable partition suitable for
 * counting "how many weeks has the user fully planned" over time. */
export function getWeekKey(date: Date): string {
  const day = date.getDay(); // 0=Sun..6=Sat
  const diffToMonday = day === 0 ? -6 : 1 - day;
  return toDateKey(addDays(date, diffToMonday));
}

/** Minimal shape this module needs from a planned_meals row — kept local
 * (not imported from `data/plannedMeals.ts`) so `engine/` stays decoupled
 * from `data/`, matching the rest of this app's dependency direction. */
export interface PlannedSlotEntry {
  plannedDate: string;
  mealSlot: string;
}

/** A week is "fully planned" once all 7 days x 4 meal slots are filled. */
export function isWeekFullyPlanned(entriesForWeek: PlannedSlotEntry[]): boolean {
  const filledSlots = new Set(entriesForWeek.map((e) => `${e.plannedDate}|${e.mealSlot}`));
  return filledSlots.size === 28;
}

/** Buckets a user's full planned_meals history into calendar weeks (see
 * `getWeekKey`) — exported separately from `computeFullyPlannedWeekKeys`
 * so the Multi-Condition Master check (which needs each week's actual
 * recipe ids, not just whether it's fully planned) can reuse the same
 * grouping. Generic over `T` (constrained to `PlannedSlotEntry`'s two
 * fields) so a caller passing a richer type (e.g. `data/plannedMeals.ts`'s
 * `PlannedMealEntry`, which also has `recipeId`) gets that richer type
 * back out, not the narrowed local shape. */
export function groupPlannedEntriesByWeek<T extends PlannedSlotEntry>(allPlannedEntries: T[]): Map<string, T[]> {
  const byWeek = new Map<string, T[]>();
  for (const entry of allPlannedEntries) {
    const weekKey = getWeekKey(fromDateKey(entry.plannedDate));
    const bucket = byWeek.get(weekKey);
    if (bucket) {
      bucket.push(entry);
    } else {
      byWeek.set(weekKey, [entry]);
    }
  }
  return byWeek;
}

/** Buckets a user's full planned_meals history into calendar weeks (see
 * `getWeekKey`) and returns the week keys that are fully planned. */
export function computeFullyPlannedWeekKeys(allPlannedEntries: PlannedSlotEntry[]): Set<string> {
  const fullyPlanned = new Set<string>();
  for (const [weekKey, entries] of groupPlannedEntriesByWeek(allPlannedEntries)) {
    if (isWeekFullyPlanned(entries)) {
      fullyPlanned.add(weekKey);
    }
  }
  return fullyPlanned;
}

/**
 * Consecutive fully-planned-week count ending with the current week, with
 * the same 1-gap tolerance as `computeDailyTrackingStreak` but applied at
 * week granularity (tolerating a gap within the most recent 4 weeks —
 * ~30 days). The current (in-progress) week isn't treated as a break if
 * it isn't fully planned yet.
 */
export function computeWeeklyFullPlanStreak(fullyPlannedWeekKeys: Set<string>, now: Date = new Date()): number {
  const currentWeekKey = getWeekKey(now);
  let cursor = fullyPlannedWeekKeys.has(currentWeekKey) ? fromDateKey(currentWeekKey) : addDays(fromDateKey(currentWeekKey), -7);

  let streak = 0;
  let gapsUsed = 0;
  for (let weeksScanned = 0; weeksScanned < MAX_STREAK_SCAN_WEEKS; weeksScanned += 1) {
    const key = toDateKey(cursor);
    if (fullyPlannedWeekKeys.has(key)) {
      streak += 1;
    } else if (weeksScanned < WEEKLY_GAP_TOLERANCE_WEEKS && gapsUsed < MAX_GAPS_TOLERATED) {
      gapsUsed += 1;
    } else {
      break;
    }
    cursor = addDays(cursor, -7);
  }
  return streak;
}

/** Small/medium/large XP amounts (design guide §3 leaves these
 * unquantified) — engineering-estimated, same standard already used for
 * seed nutrient values elsewhere in this app; trivially retunable since
 * nothing else depends on the exact numbers. */
export const XP_VALUES = {
  slotPlanned: 10,
  mealLogged: 10,
  weekCompleted: 25,
  streakMilestone: 25,
  badgeEarned: 50,
} as const;

export interface XpInput {
  plannedSlotCount: number;
  loggedMealCount: number;
  fullyPlannedWeekCount: number;
  dailyTrackingStreak: number;
  weeklyFullPlanStreak: number;
  earnedBadgeCount: number;
}

/**
 * A "streak milestone" (design guide's "maintaining a streak milestone"
 * XP source) is defined here as every 7 days of the *current* daily
 * streak and every 4 weeks of the *current* weekly-plan streak —
 * derivable purely from the two streak numbers, no separate stored
 * history of past milestones needed.
 */
export function computeXpTotal(input: XpInput): number {
  const streakMilestoneCount = Math.floor(input.dailyTrackingStreak / 7) + Math.floor(input.weeklyFullPlanStreak / 4);
  return (
    input.plannedSlotCount * XP_VALUES.slotPlanned +
    input.loggedMealCount * XP_VALUES.mealLogged +
    input.fullyPlannedWeekCount * XP_VALUES.weekCompleted +
    streakMilestoneCount * XP_VALUES.streakMilestone +
    input.earnedBadgeCount * XP_VALUES.badgeEarned
  );
}

const XP_PER_LEVEL_STEP = 100;

export interface LevelInfo {
  level: number;
  xpIntoLevel: number;
  xpForNextLevel: number;
}

/** Cumulative XP needed to *reach* `level` (level 1 = 0 XP) — a
 * triangular curve where each level costs 100 XP more than the last
 * (level 2 at 100, level 3 at 300, level 4 at 600, ...). Uncapped: levels
 * are cosmetic-only (design guide's explicit "no gated features"), so
 * there's no reason to cap them. */
function xpThresholdForLevel(level: number): number {
  return (XP_PER_LEVEL_STEP * level * (level - 1)) / 2;
}

export function computeLevel(xpTotal: number): LevelInfo {
  let level = 1;
  while (xpThresholdForLevel(level + 1) <= xpTotal) {
    level += 1;
  }
  const currentThreshold = xpThresholdForLevel(level);
  return {
    level,
    xpIntoLevel: xpTotal - currentThreshold,
    xpForNextLevel: xpThresholdForLevel(level + 1) - currentThreshold,
  };
}

export interface BadgeEligibilityInput {
  fullyPlannedWeekCount: number;
  hasLoggedAnyMeal: boolean;
  dailyTrackingStreak: number;
  hasFavoritedAnyRecipe: boolean;
  favoritedRecipeCount: number;
  /** Computed by the caller — requires recipe-provider profile lookups
   * and the evaluator, both outside this module's pure/local-data-only
   * scope. See `domains/gamification/gamificationSnapshot.ts`. */
  multiConditionMasterAchieved: boolean;
}

/** Returns the badge ids that are newly eligible (criteria met) but not
 * already in `alreadyEarned` — the caller persists these via
 * `data/earnedBadges.ts`'s `awardBadge`. */
export function evaluateBadgeEligibility(input: BadgeEligibilityInput, alreadyEarned: Set<BadgeId>): BadgeId[] {
  const isMet: Record<BadgeId, boolean> = {
    first_week_planned: input.fullyPlannedWeekCount >= 1,
    full_plate: input.fullyPlannedWeekCount >= 4,
    logged_in: input.hasLoggedAnyMeal,
    seven_day_tracker: input.dailyTrackingStreak >= 7,
    cookbook_started: input.hasFavoritedAnyRecipe,
    recipe_collector: input.favoritedRecipeCount >= 25,
    multi_condition_master: input.multiConditionMasterAchieved,
  };

  return BADGE_DEFINITIONS.filter((def) => isMet[def.id] && !alreadyEarned.has(def.id)).map((def) => def.id);
}

export interface BadgeProgress {
  badgeId: BadgeId;
  remaining: number;
}

/**
 * For notification copy's "you're N away from X" encouragement (owner
 * request, 2026-07-24): of the count-based badges — favoriting toward
 * Recipe Collector (25), a daily streak toward 7-Day Tracker (7), fully-
 * planned weeks toward Full Plate (4) — returns whichever unearned one is
 * closest to completion. Binary (earned-or-not-on-first-action) badges
 * (`logged_in`, `cookbook_started`, `multi_condition_master`) aren't
 * meaningful "near misses" and are excluded. Also excludes a candidate
 * with zero progress yet (`current === 0`) — "you're 25 away" isn't
 * encouraging, it's just the full requirement restated.
 */
export function findNearestBadgeProgress(
  input: Pick<BadgeEligibilityInput, 'fullyPlannedWeekCount' | 'dailyTrackingStreak' | 'favoritedRecipeCount'>,
  alreadyEarned: Set<BadgeId>
): BadgeProgress | null {
  const candidates: { badgeId: BadgeId; current: number; target: number }[] = [
    { badgeId: 'recipe_collector', current: input.favoritedRecipeCount, target: 25 },
    { badgeId: 'seven_day_tracker', current: input.dailyTrackingStreak, target: 7 },
    { badgeId: 'full_plate', current: input.fullyPlannedWeekCount, target: 4 },
  ];

  const inProgress = candidates
    .filter((c) => !alreadyEarned.has(c.badgeId) && c.current > 0 && c.current < c.target)
    .map((c) => ({ badgeId: c.badgeId, remaining: c.target - c.current }));

  if (inProgress.length === 0) {
    return null;
  }
  return inProgress.reduce((closest, c) => (c.remaining < closest.remaining ? c : closest));
}
