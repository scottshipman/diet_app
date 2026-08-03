import {
  buildBadgeEarnedMessage,
  buildDripMessage,
  buildMealCheckInMessage,
  buildNutrientGoalMessage,
  buildWeeklyReminderMessage,
} from '../notificationContent';
import type { MicronutrientGridItem } from '../types';

function gridItem(overrides: Partial<MicronutrientGridItem> = {}): MicronutrientGridItem {
  return {
    nutrient: 'ironMg',
    label: 'Iron',
    value: 10,
    limit: 18,
    percentOfLimit: 0.7,
    status: 'caution',
    source: 'test',
    fromConditionRule: false,
    ...overrides,
  };
}

describe('buildWeeklyReminderMessage', () => {
  it('invites planning when the week is entirely empty', () => {
    expect(buildWeeklyReminderMessage(0)).toEqual({ title: 'Plan your week', body: 'Ready to plan next week?' });
  });

  it('encourages finishing when partially planned, with the exact design-guide wording', () => {
    expect(buildWeeklyReminderMessage(3)).toEqual({
      title: 'Finish your plan',
      body: "You've planned 3 of 7 days — want to finish the week?",
    });
  });

  it('acknowledges a fully-planned week', () => {
    expect(buildWeeklyReminderMessage(7).body).toMatch(/fully planned/i);
  });
});

describe('buildMealCheckInMessage', () => {
  it('returns null when nothing is unlogged', () => {
    expect(buildMealCheckInMessage([])).toBeNull();
  });

  it('joins two unlogged slots naturally', () => {
    expect(buildMealCheckInMessage(['lunch', 'dinner'])?.body).toBe('How did lunch and dinner go today?');
  });

  it('joins three+ unlogged slots with an Oxford comma', () => {
    expect(buildMealCheckInMessage(['breakfast', 'lunch', 'dinner'])?.body).toBe(
      'How did breakfast, lunch, and dinner go today?'
    );
  });
});

describe('buildDripMessage', () => {
  it('uses the shortest-gap tone for small thresholds', () => {
    const message = buildDripMessage(2, null, new Map());
    expect(message.body).toContain('couple of days');
  });

  it('uses the mid-gap tone for week-scale thresholds', () => {
    const message = buildDripMessage(7, null, new Map());
    expect(message.body).toContain('about a week');
  });

  it('uses the longest-gap, no-pressure tone for large thresholds', () => {
    const message = buildDripMessage(14, null, new Map());
    expect(message.body).toContain('couple weeks');
    expect(message.body.toLowerCase()).toContain('no pressure');
  });

  it('appends near-miss encouragement when a badge is close', () => {
    const message = buildDripMessage(2, { badgeId: 'seven_day_tracker', remaining: 1 }, new Map([['seven_day_tracker', '7-Day Tracker']]));
    expect(message.body).toContain('You\'re also just 1 step away from earning "7-Day Tracker"!');
  });

  it('uses plural "steps" for more than 1 remaining', () => {
    const message = buildDripMessage(2, { badgeId: 'recipe_collector', remaining: 3 }, new Map([['recipe_collector', 'Recipe Collector']]));
    expect(message.body).toContain('3 steps away');
  });

  it('does not append anything when there is no near-miss', () => {
    const message = buildDripMessage(2, null, new Map());
    expect(message.body).not.toContain('away from earning');
  });
});

describe('buildBadgeEarnedMessage', () => {
  it('includes the badge name and description', () => {
    const message = buildBadgeEarnedMessage({ id: 'logged_in', name: 'Logged In', description: 'Logged your first tracked meal.' });
    expect(message).toEqual({ title: 'Badge earned!', body: 'Logged In — Logged your first tracked meal.' });
  });
});

describe('buildNutrientGoalMessage', () => {
  it('returns null when nothing is close', () => {
    expect(buildNutrientGoalMessage([gridItem({ percentOfLimit: 0.2 })])).toBeNull();
  });

  it('returns null when the closest caution item is condition-rule-sourced (could be a ceiling, not a target)', () => {
    expect(buildNutrientGoalMessage([gridItem({ percentOfLimit: 0.9, fromConditionRule: true })])).toBeNull();
  });

  it('returns null for an already-fits item, however close it looks', () => {
    expect(buildNutrientGoalMessage([gridItem({ percentOfLimit: 0.99, status: 'fits' })])).toBeNull();
  });

  it('builds an encouraging message for a genuinely close general-reference nutrient, without naming it (lock-screen privacy, security review 2026-08-03)', () => {
    const message = buildNutrientGoalMessage([gridItem({ nutrient: 'ironMg', label: 'Iron', percentOfLimit: 0.85 })]);
    expect(message?.body).not.toContain('Iron');
    expect(message?.body).toContain('open Convita');
  });

  it('still returns a message when the closest of several near-miss candidates qualifies', () => {
    const message = buildNutrientGoalMessage([
      gridItem({ nutrient: 'ironMg', label: 'Iron', percentOfLimit: 0.65 }),
      gridItem({ nutrient: 'calciumMg', label: 'Calcium', percentOfLimit: 0.9 }),
    ]);
    expect(message).not.toBeNull();
    expect(message?.body).not.toContain('Iron');
    expect(message?.body).not.toContain('Calcium');
  });
});
