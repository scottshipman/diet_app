/**
 * Pure notification-copy builders (2026-07-24) — no RN/DB/expo-notifications
 * imports, same convention as the rest of `engine/`. Every message follows
 * the design guide's standing anti-guilt tone rule (same principle behind
 * the streak-freeze mechanic): never punitive, never "you failed to...",
 * always framed as an invitation or encouragement.
 */

import type { BadgeDefinition, BadgeId, BadgeProgress } from './gamification';
import type { MicronutrientGridItem } from './types';

export interface NotificationMessage {
  title: string;
  body: string;
}

function joinNaturally(items: string[]): string {
  if (items.length === 1) {
    return items[0];
  }
  if (items.length === 2) {
    return `${items[0]} and ${items[1]}`;
  }
  return `${items.slice(0, -1).join(', ')}, and ${items[items.length - 1]}`;
}

/** Appends "you're also N away from {badge}!" when there's a genuine
 * near-miss to mention — shared by any message type that wants to
 * opportunistically surface it (currently just the drip reminder). */
function appendNearMiss(body: string, nearestBadgeProgress: BadgeProgress | null, badgeNameById: Map<BadgeId, string>): string {
  if (!nearestBadgeProgress) {
    return body;
  }
  const name = badgeNameById.get(nearestBadgeProgress.badgeId);
  if (!name) {
    return body;
  }
  const unit = nearestBadgeProgress.remaining === 1 ? 'step' : 'steps';
  return `${body} You're also just ${nearestBadgeProgress.remaining} ${unit} away from earning "${name}"!`;
}

/**
 * Design guide §4, verbatim wording: zero planned → invitation; partial →
 * encouragement with the real day count. `plannedDaysCount` is *days with
 * at least one filled slot* (0-7), not the raw 28-slot count — matching
 * the design guide's own "3 of 7 days" framing exactly.
 */
export function buildWeeklyReminderMessage(plannedDaysCount: number): NotificationMessage {
  if (plannedDaysCount === 0) {
    return { title: 'Plan your week', body: 'Ready to plan next week?' };
  }
  if (plannedDaysCount < 7) {
    return { title: 'Finish your plan', body: `You've planned ${plannedDaysCount} of 7 days — want to finish the week?` };
  }
  return { title: 'All set', body: 'Your week is fully planned — nice work!' };
}

/**
 * Design guide §4's end-of-day digest ("How did lunch and dinner go
 * today?") — batched into one notification per day rather than one per
 * slot, per the design guide's explicit fatigue-prevention instruction.
 * `null` when nothing is unlogged (nothing to ask about).
 */
export function buildMealCheckInMessage(unloggedMealSlots: string[]): NotificationMessage | null {
  if (unloggedMealSlots.length === 0) {
    return null;
  }
  return { title: 'How did today go?', body: `How did ${joinNaturally(unloggedMealSlots)} go today?` };
}

/**
 * Re-engagement drip (owner request, 2026-07-24) — evergreen, threshold-
 * bucketed copy (not exact-day-matched) so it works for whatever the
 * configured `/config` drip schedule actually is, not just the bundled
 * [2,5,7,14] default. Opportunistically appends near-miss encouragement.
 */
export function buildDripMessage(
  thresholdDays: number,
  nearestBadgeProgress: BadgeProgress | null,
  badgeNameById: Map<BadgeId, string>
): NotificationMessage {
  const base: NotificationMessage =
    thresholdDays <= 3
      ? { title: 'Ready to plan?', body: "It's been a couple of days since your last meal plan — want to line up what's next?" }
      : thresholdDays <= 9
        ? { title: 'Your plan is wide open', body: "It's been about a week since you planned ahead. A few minutes now sets up your whole week." }
        : {
            title: 'Whenever you\'re ready',
            body: "It's been a couple weeks since your last plan — no pressure, just a nudge whenever you want to jump back in.",
          };

  return { title: base.title, body: appendNearMiss(base.body, nearestBadgeProgress, badgeNameById) };
}

/** "Badge earned!" — used both for the in-app toast's push-notification
 * counterpart (badge earned while backgrounded/on another screen). */
export function buildBadgeEarnedMessage(badge: BadgeDefinition): NotificationMessage {
  return { title: 'Badge earned!', body: `${badge.name} — ${badge.description}` };
}

/**
 * "You're close to meeting your nutrient goals" (owner example,
 * 2026-07-24) — deliberately only considers `fromConditionRule: false`
 * grid rows. Those are always general-DRI-adequacy (floor/target)
 * semantics (`micronutrients.ts`: `status = percentOfLimit >=
 * adequacyThresholdPct ? 'fits' : 'caution'`), so "close" unambiguously
 * means "almost meeting a target you want to reach." A condition-rule
 * match could instead be a *ceiling* (e.g. CKD's potassium limit), where
 * "close" means "approaching a limit you want to stay under" — the
 * opposite framing — so those are excluded to avoid ever encouraging a
 * user toward a ceiling. `null` when nothing is genuinely close.
 *
 * Deliberately generic copy (security review, 2026-08-03): this text is
 * what iOS/Android show on the lock screen, unauthenticated. Naming the
 * specific nutrient here (e.g. "your Iron goal") was itself a mild
 * disclosure that the device owner uses a health-tracking app, on a
 * shared/unlocked device — the same information is still one tap away,
 * inside the app, once actually opened.
 */
export function buildNutrientGoalMessage(micronutrientGrid: MicronutrientGridItem[]): NotificationMessage | null {
  const NEAR_MISS_THRESHOLD_PCT = 0.6;
  const closest = micronutrientGrid
    .filter((item) => !item.fromConditionRule && item.status === 'caution' && item.percentOfLimit >= NEAR_MISS_THRESHOLD_PCT)
    .sort((a, b) => b.percentOfLimit - a.percentOfLimit)[0];

  if (!closest) {
    return null;
  }

  return {
    title: 'Almost there!',
    body: "You're close to meeting one of your weekly nutrition goals — open Convita to see which one.",
  };
}
