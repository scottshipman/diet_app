import * as Notifications from 'expo-notifications';
import type { Database } from '@nozbe/watermelondb';

import { getActiveConditionIds } from '../../data/activeConditions';
import { getFavoriteRecipeIds } from '../../data/favoriteRecipes';
import { getAllFoodLogEntries, getFoodLogEntriesInRange, getTodayRange } from '../../data/foodLog';
import { getSentCountForDay, hasBeenSent, recordSent } from '../../data/notificationLog';
import {
  getNotificationPreferences,
  getNotificationPreferencesCreatedAt,
  type NotificationPreferencesData,
} from '../../data/notificationPreferences';
import { getAllPlannedMeals, getPlannedMealsForDates, getPlannerWeekDates } from '../../data/plannedMeals';
import type { PlannedMealEntry } from '../../data/plannedMeals';
import { sumNutrientProfiles } from '../../engine/aggregate';
import {
  BADGE_DEFINITIONS,
  computeFullyPlannedWeekKeys,
  findNearestBadgeProgress,
  type BadgeId,
  type BadgeProgress,
} from '../../engine/gamification';
import { buildMicronutrientGrid } from '../../engine/micronutrients';
import {
  buildBadgeEarnedMessage,
  buildDripMessage,
  buildMealCheckInMessage,
  buildNutrientGoalMessage,
  buildWeeklyReminderMessage,
  type NotificationMessage,
} from '../../engine/notificationContent';
import type { MealType } from '../../providers/RecipeProvider';
import { getDripScheduleDays } from '../../providers/real/remoteNotificationConfig';
import { computeGamificationSnapshot } from '../gamification/gamificationSnapshot';

/**
 * Local-notification orchestration (2026-07-24, revised 2026-07-23). One
 * entry point, `recomputeAndScheduleNotifications`, called on app launch
 * and every foreground resume (see `navigation/RootNavigator.tsx`) —
 * there is no other trigger, because Expo-managed apps have no
 * general-purpose background execution (no headless-JS/background-fetch
 * task on either platform); this is the honest, only-feasible model (see
 * the plan's "Context" section for the full reasoning).
 *
 * That constraint means a candidate can only be treated as "fire right
 * now" (`trigger: null`) if it's fundamentally impossible to predict
 * ahead of time (`badge_earned` — we can't know when a badge will be
 * earned before it happens) or if it's already true as of this app-open
 * (a plan-gap threshold already crossed by the time the app was
 * reopened). Anything with a knowable future date — `weekly_reminder`,
 * `meal_check_in`'s digest, and now every not-yet-crossed `drip_gap`
 * threshold — is scheduled with a real future OS `DATE` trigger, so it
 * still fires even if the app is never reopened again. This is what
 * makes the plan-gap re-engagement drip actually work: the whole point
 * is to reach a user who has stopped opening the app, so it cannot
 * depend on a future app-open to be evaluated live.
 *
 * Content is still only ever as fresh as the app-open that scheduled it
 * (a deliberate scope simplification, same bounded-freshness tradeoff
 * documented for badge/drip copy generally) — EXCEPT for `drip_gap`,
 * where the underlying *anchor* (the gap-start date) can become invalid
 * entirely if the user plans again before a prescheduled drip fires. For
 * that one case, every run cancels any pending `drip_gap` OS
 * notification whose dedupe key isn't among the currently-valid set (see
 * `cancelStaleDripNotifications`) before scheduling fresh ones — the
 * only use of `getAllScheduledNotificationsAsync`/
 * `cancelScheduledNotificationAsync` in this module.
 */

// Module-scope side effect (runs once, on first import — this module is
// imported early by RootNavigator.tsx) so a notification that fires while
// the app is already in the foreground (e.g. a badge-earned push while
// the user is on Planner, not Progress/Tracker) still shows as a banner
// instead of being silently swallowed, which is expo-notifications'
// default foreground behavior without a handler set.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

const WEEKDAY_INDEX: Record<NotificationPreferencesData['weeklyReminderDay'], number> = {
  sunday: 0,
  monday: 1,
  tuesday: 2,
  wednesday: 3,
  thursday: 4,
  friday: 5,
  saturday: 6,
};

/** Engineering-judgment defaults (owner-approved via the plan) — nothing
 * in the schema maps a meal_slot to a clock time today. */
const MEAL_SLOT_TYPICAL_TIME: Record<MealType, { hour: number; minute: number }> = {
  breakfast: { hour: 8, minute: 0 },
  lunch: { hour: 12, minute: 30 },
  dinner: { hour: 18, minute: 30 },
  snack: { hour: 15, minute: 0 },
};
const CHECK_IN_DELAY_MINUTES = 90;
const MEAL_CHECK_IN_DIGEST_HOUR = 20;
const MEAL_CHECK_IN_DIGEST_MINUTE = 30;
/** Clock time for prescheduled plan-gap drip notifications — a mid-morning
 * slot, distinct from the evening meal-check-in digest. */
const DRIP_NOTIFICATION_HOUR = 10;
const DRIP_NOTIFICATION_MINUTE = 0;

/** Owner-confirmed priority when more candidates are eligible than the
 * 2/day cap allows (2026-07-24): most rewarding/time-sensitive first. */
type NotificationType = 'badge_earned' | 'drip_gap' | 'weekly_reminder' | 'meal_check_in';
const PRIORITY_ORDER: NotificationType[] = ['badge_earned', 'drip_gap', 'weekly_reminder', 'meal_check_in'];

interface NotificationCandidate {
  type: NotificationType;
  dedupeKey: string;
  message: NotificationMessage;
  trigger: Notifications.NotificationTriggerInput;
}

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

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function daysBetween(from: Date, to: Date): number {
  const MS_PER_DAY = 1000 * 60 * 60 * 24;
  return Math.round((startOfDay(to).getTime() - startOfDay(from).getTime()) / MS_PER_DAY);
}

/** The concrete Date a candidate will actually fire at — `now` for an
 * immediate (`trigger: null`) candidate, otherwise its `DATE` trigger. */
function triggerDate(trigger: Notifications.NotificationTriggerInput, now: Date): Date {
  return trigger && typeof trigger === 'object' && 'date' in trigger ? new Date(trigger.date) : now;
}

/** Requests OS permission once if never asked; never re-prompts after a
 * denial (standard OS behavior — `requestPermissionsAsync` just returns
 * the current denied status, no new native dialog). */
async function ensurePermission(): Promise<boolean> {
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) {
    return true;
  }
  if (!current.canAskAgain) {
    return false;
  }
  const requested = await Notifications.requestPermissionsAsync();
  return requested.granted;
}

/**
 * Plan-gap re-engagement drip (owner request, 2026-07-24; prescheduling
 * added 2026-07-23 — see the module doc comment for why). Gap anchor is
 * the latest `planned_meals.planned_date` across all history (any date,
 * not just future) — once that day arrives with nothing beyond it, the
 * gap has started ("the plan has no future entries," the owner's own
 * phrasing), so `gapDays >= 0` (anchor is today or earlier) is eligible;
 * only a genuinely *future* anchor (the plan still covers a day ahead)
 * means there's no gap at all yet. A user who has never planned anything
 * has no such date; `notification_preferences.createdAt` (set when
 * onboarding's notification step, or a later Settings save, first
 * completes) is the best available proxy for "since when should this
 * user have been planning," since nothing else in the schema tracks
 * onboarding completion time.
 *
 * Returns up to two kinds of candidate:
 * - At most one **catch-up** candidate (`trigger: null`) for the single
 *   *largest already-crossed* threshold, for when the app is reopened
 *   after a gap has already grown past one or more tiers — earlier tiers
 *   for the same gap are superseded, never sent after the fact.
 * - One **prescheduled** candidate (a real future `DATE` trigger) for
 *   every threshold not yet reached, computed from the current anchor —
 *   this is what lets the drip actually reach a user who never reopens
 *   the app again before some tiers arrive.
 */
async function computeDripCandidates(
  allPlannedMeals: PlannedMealEntry[],
  notificationPreferencesCreatedAt: Date | null,
  nearestBadgeProgress: BadgeProgress | null,
  badgeNameById: Map<BadgeId, string>,
  now: Date
): Promise<NotificationCandidate[]> {
  const latestPlannedDateKey = allPlannedMeals.reduce<string | null>(
    (latest, entry) => (!latest || entry.plannedDate > latest ? entry.plannedDate : latest),
    null
  );

  const anchorKey = latestPlannedDateKey ?? (notificationPreferencesCreatedAt ? toDateKey(notificationPreferencesCreatedAt) : null);
  if (!anchorKey) {
    return [];
  }

  const anchorDate = fromDateKey(anchorKey);
  const gapDays = daysBetween(anchorDate, now);
  if (gapDays < 0) {
    return [];
  }

  const thresholds = await getDripScheduleDays();
  const candidates: NotificationCandidate[] = [];

  const crossedThresholds = thresholds.filter((t) => gapDays >= t);
  if (crossedThresholds.length > 0) {
    const largestCrossed = Math.max(...crossedThresholds);
    candidates.push({
      type: 'drip_gap',
      dedupeKey: `drip_gap:${anchorKey}:${largestCrossed}`,
      message: buildDripMessage(largestCrossed, nearestBadgeProgress, badgeNameById),
      trigger: null,
    });
  }

  const notYetCrossedThresholds = thresholds.filter((t) => gapDays < t);
  for (const threshold of notYetCrossedThresholds) {
    const targetDate = new Date(
      anchorDate.getFullYear(),
      anchorDate.getMonth(),
      anchorDate.getDate() + threshold,
      DRIP_NOTIFICATION_HOUR,
      DRIP_NOTIFICATION_MINUTE,
      0,
      0
    );
    candidates.push({
      type: 'drip_gap',
      dedupeKey: `drip_gap:${anchorKey}:${threshold}`,
      message: buildDripMessage(threshold, nearestBadgeProgress, badgeNameById),
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: targetDate },
    });
  }

  return candidates;
}

/**
 * Cancels any pending OS-scheduled `drip_gap` notification whose dedupe
 * key isn't in `currentValidDedupeKeys` — i.e. it was prescheduled for an
 * anchor that no longer applies, most commonly because the user planned
 * again and resolved the gap before it fired. Every scheduled
 * notification's `content.data` carries its own `dedupeKey` (see the
 * scheduling loop below) specifically so this lookup doesn't need any
 * bookkeeping of native identifiers in our own DB.
 */
async function cancelStaleDripNotifications(currentValidDedupeKeys: Set<string>): Promise<void> {
  const pending = await Notifications.getAllScheduledNotificationsAsync();
  const stale = pending.filter((notification) => {
    const data = notification.content.data as { type?: string; dedupeKey?: string } | undefined;
    return data?.type === 'drip_gap' && !!data.dedupeKey && !currentValidDedupeKeys.has(data.dedupeKey);
  });
  await Promise.all(stale.map((notification) => Notifications.cancelScheduledNotificationAsync(notification.identifier)));
}

/** Next future occurrence of `day`/`time` strictly after `now` — if today
 * *is* the configured day but the time already passed, jumps to next
 * week; otherwise uses today (if the time hasn't passed yet) or the
 * coming occurrence of that weekday. */
function computeNextWeeklyOccurrence(day: NotificationPreferencesData['weeklyReminderDay'], time: string, now: Date): Date {
  const [hour, minute] = time.split(':').map(Number);
  const targetWeekday = WEEKDAY_INDEX[day];
  const daysUntil = (targetWeekday - now.getDay() + 7) % 7;
  const candidate = new Date(now.getFullYear(), now.getMonth(), now.getDate() + daysUntil, hour, minute, 0, 0);
  if (candidate.getTime() <= now.getTime()) {
    return new Date(candidate.getFullYear(), candidate.getMonth(), candidate.getDate() + 7, hour, minute, 0, 0);
  }
  return candidate;
}

async function computeWeeklyReminderCandidate(
  database: Database,
  prefs: NotificationPreferencesData,
  now: Date
): Promise<NotificationCandidate> {
  const occurrence = computeNextWeeklyOccurrence(prefs.weeklyReminderDay, prefs.weeklyReminderTime, now);
  const plannedNextWeek = await getPlannedMealsForDates(database, getPlannerWeekDates(now));
  const plannedDaysCount = new Set(plannedNextWeek.map((entry) => entry.plannedDate)).size;

  return {
    type: 'weekly_reminder',
    dedupeKey: `weekly_reminder:${toDateKey(occurrence)}`,
    message: buildWeeklyReminderMessage(plannedDaysCount),
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: occurrence },
  };
}

/** Fixed end-of-day digest time; if already past it when detected, fires
 * right away rather than waiting until tomorrow. */
function computeDigestTrigger(now: Date): Notifications.NotificationTriggerInput {
  const target = new Date(now.getFullYear(), now.getMonth(), now.getDate(), MEAL_CHECK_IN_DIGEST_HOUR, MEAL_CHECK_IN_DIGEST_MINUTE, 0, 0);
  if (target.getTime() > now.getTime()) {
    return { type: Notifications.SchedulableTriggerInputTypes.DATE, date: target };
  }
  return null;
}

/**
 * Design guide §4: "~90 minutes after a planned meal's typical time,"
 * batched into one end-of-day digest by default (`mealCheckInGranularity
 * === 'digest'`), or one notification per still-eligible slot if the user
 * opted into `'per_meal'`. "Unlogged" reuses the same
 * planned-vs-logged-by-recipeId matching `TrackerScreen.tsx` already
 * uses for its own pending-planned-meals list.
 */
async function computeMealCheckInCandidates(
  database: Database,
  prefs: NotificationPreferencesData,
  now: Date
): Promise<NotificationCandidate[]> {
  const todayKey = toDateKey(now);
  const { start, end } = getTodayRange(now);
  const [todayPlanned, todayLogged] = await Promise.all([
    getPlannedMealsForDates(database, [todayKey]),
    getFoodLogEntriesInRange(database, start, end),
  ]);

  const loggedRecipeIds = new Set(todayLogged.map((entry) => entry.recipeId).filter((id): id is string => !!id));

  const eligibleSlots = todayPlanned.filter((planned) => {
    if (loggedRecipeIds.has(planned.recipeId)) {
      return false;
    }
    const typical = MEAL_SLOT_TYPICAL_TIME[planned.mealSlot];
    const checkInTime = new Date(now.getFullYear(), now.getMonth(), now.getDate(), typical.hour, typical.minute, 0, 0);
    checkInTime.setMinutes(checkInTime.getMinutes() + CHECK_IN_DELAY_MINUTES);
    return now.getTime() >= checkInTime.getTime();
  });

  if (eligibleSlots.length === 0) {
    return [];
  }

  const trigger = computeDigestTrigger(now);

  if (prefs.mealCheckInGranularity === 'per_meal') {
    return eligibleSlots.flatMap((slot) => {
      const message = buildMealCheckInMessage([slot.mealSlot]);
      return message ? [{ type: 'meal_check_in' as const, dedupeKey: `meal_check_in:${todayKey}:${slot.mealSlot}`, message, trigger }] : [];
    });
  }

  const message = buildMealCheckInMessage(eligibleSlots.map((slot) => slot.mealSlot));
  return message ? [{ type: 'meal_check_in', dedupeKey: `meal_check_in:${todayKey}`, message, trigger }] : [];
}

/**
 * The one entry point. Fetches everything every candidate needs, builds
 * the candidate list, sorts by the owner-confirmed priority, takes up to
 * whatever's left of today's 2-notification cap, schedules each via
 * `expo-notifications`, and logs it. No-ops entirely if OS permission
 * isn't granted.
 */
export async function recomputeAndScheduleNotifications(database: Database): Promise<void> {
  const granted = await ensurePermission();
  if (!granted) {
    return;
  }

  const now = new Date();

  const [prefs, prefsCreatedAt, allPlannedMeals, allFoodLogEntries, favoriteIds, snapshot] = await Promise.all([
    getNotificationPreferences(database),
    getNotificationPreferencesCreatedAt(database),
    getAllPlannedMeals(database),
    getAllFoodLogEntries(database),
    getFavoriteRecipeIds(database),
    computeGamificationSnapshot(database),
  ]);

  const badgeNameById = new Map<BadgeId, string>(BADGE_DEFINITIONS.map((def) => [def.id, def.name]));
  const alreadyEarnedIds = new Set<BadgeId>(snapshot.badges.filter((b) => b.earned).map((b) => b.definition.id));
  const nearestBadgeProgress = findNearestBadgeProgress(
    {
      fullyPlannedWeekCount: computeFullyPlannedWeekKeys(allPlannedMeals).size,
      dailyTrackingStreak: snapshot.dailyTrackingStreak,
      favoritedRecipeCount: favoriteIds.size,
    },
    alreadyEarnedIds
  );

  const candidates: NotificationCandidate[] = [];

  for (const badge of snapshot.justEarnedBadges) {
    candidates.push({
      type: 'badge_earned',
      dedupeKey: `badge_earned:${badge.id}`,
      message: buildBadgeEarnedMessage(badge),
      trigger: null,
    });
  }

  const dripCandidates = await computeDripCandidates(allPlannedMeals, prefsCreatedAt, nearestBadgeProgress, badgeNameById, now);
  await cancelStaleDripNotifications(new Set(dripCandidates.map((c) => c.dedupeKey)));
  candidates.push(...dripCandidates);

  // The "close to your nutrient goals" message (owner example, 2026-07-24)
  // rides along on the soonest-firing drip candidate's body when both are
  // true — it's content layered onto an existing type, not a 5th
  // standalone one (see the plan's "Engineering-judgment scope calls").
  if (dripCandidates.length > 0) {
    const rollingWeekEntries = allFoodLogEntries.filter(
      (entry) => entry.loggedAt.getTime() >= now.getTime() - 7 * 24 * 60 * 60 * 1000
    );
    if (rollingWeekEntries.length > 0) {
      const activeConditionIds = await getActiveConditionIds(database);
      const weekTotal = sumNutrientProfiles(rollingWeekEntries.map((entry) => entry.profile));
      const grid = buildMicronutrientGrid(weekTotal, activeConditionIds);
      const nutrientGoalMessage = buildNutrientGoalMessage(grid);
      if (nutrientGoalMessage) {
        const soonest = dripCandidates.reduce((earliest, candidate) =>
          triggerDate(candidate.trigger, now).getTime() < triggerDate(earliest.trigger, now).getTime() ? candidate : earliest
        );
        soonest.message = { title: nutrientGoalMessage.title, body: `${soonest.message.body} ${nutrientGoalMessage.body}` };
      }
    }
  }

  if (prefs) {
    candidates.push(await computeWeeklyReminderCandidate(database, prefs, now));
    if (prefs.mealCheckInsEnabled) {
      candidates.push(...(await computeMealCheckInCandidates(database, prefs, now)));
    }
  }

  const priorityRank = new Map(PRIORITY_ORDER.map((type, index) => [type, index]));
  const sorted = [...candidates].sort((a, b) => (priorityRank.get(a.type) ?? 0) - (priorityRank.get(b.type) ?? 0));

  const eligible: NotificationCandidate[] = [];
  for (const candidate of sorted) {
    if (!(await hasBeenSent(database, candidate.dedupeKey))) {
      eligible.push(candidate);
    }
  }

  // The 2/day cap applies per *target* day, not per app-open — necessary
  // now that drip candidates can be prescheduled days ahead of today, each
  // competing for its own day's budget rather than today's. `eligible` is
  // already priority-sorted, and Map preserves insertion order, so each
  // day's bucket stays in priority order without re-sorting.
  const byTargetDay = new Map<string, NotificationCandidate[]>();
  for (const candidate of eligible) {
    const dayKey = toDateKey(triggerDate(candidate.trigger, now));
    const bucket = byTargetDay.get(dayKey) ?? [];
    bucket.push(candidate);
    byTargetDay.set(dayKey, bucket);
  }

  const toSchedule: NotificationCandidate[] = [];
  for (const [dayKey, dayCandidates] of byTargetDay) {
    const sentCountForDay = await getSentCountForDay(database, fromDateKey(dayKey));
    const remainingSlots = Math.max(0, 2 - sentCountForDay);
    toSchedule.push(...dayCandidates.slice(0, remainingSlots));
  }

  for (const candidate of toSchedule) {
    await Notifications.scheduleNotificationAsync({
      content: {
        title: candidate.message.title,
        body: candidate.message.body,
        data: { type: candidate.type, dedupeKey: candidate.dedupeKey },
      },
      trigger: candidate.trigger,
    });
    await recordSent(database, candidate.type, candidate.dedupeKey, triggerDate(candidate.trigger, now));
  }
}
