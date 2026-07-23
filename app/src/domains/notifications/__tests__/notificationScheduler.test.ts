const mockGetPermissionsAsync = jest.fn();
const mockRequestPermissionsAsync = jest.fn();
const mockScheduleNotificationAsync = jest.fn();
const mockGetAllScheduledNotificationsAsync = jest.fn();
const mockCancelScheduledNotificationAsync = jest.fn();

jest.mock('expo-notifications', () => ({
  setNotificationHandler: jest.fn(),
  getPermissionsAsync: (...args: unknown[]) => mockGetPermissionsAsync(...args),
  requestPermissionsAsync: (...args: unknown[]) => mockRequestPermissionsAsync(...args),
  scheduleNotificationAsync: (...args: unknown[]) => mockScheduleNotificationAsync(...args),
  getAllScheduledNotificationsAsync: (...args: unknown[]) => mockGetAllScheduledNotificationsAsync(...args),
  cancelScheduledNotificationAsync: (...args: unknown[]) => mockCancelScheduledNotificationAsync(...args),
  SchedulableTriggerInputTypes: { DATE: 'date' },
}));

jest.mock('../../../providers/real/remoteNotificationConfig', () => ({
  getDripScheduleDays: jest.fn(),
}));

import { createDatabase } from '../../../data/database';
import { getTodaysSentCount, hasBeenSent } from '../../../data/notificationLog';
import { saveNotificationPreferences } from '../../../data/notificationPreferences';
import { logManualFoodEntry } from '../../../data/foodLog';
import { setPlannedMeal } from '../../../data/plannedMeals';
import { setRecipeFavorited } from '../../../data/favoriteRecipes';
import { getDripScheduleDays } from '../../../providers/real/remoteNotificationConfig';
import type { NutrientProfile } from '../../../engine/types';
import { recomputeAndScheduleNotifications } from '../notificationScheduler';

const mockedGetDripScheduleDays = getDripScheduleDays as jest.Mock;

function profile(overrides: Partial<NutrientProfile> = {}): NutrientProfile {
  return {
    calories: 200,
    sodiumMg: 100,
    potassiumMg: 200,
    phosphorusMg: 100,
    saturatedFatG: 1,
    transFatG: 0,
    addedSugarG: 0,
    fiberG: 2,
    proteinG: 10,
    omega3G: 0.1,
    carbsG: 20,
    fatG: 5,
    ironMg: 1,
    vitaminDMcg: 1,
    calciumMg: 50,
    zincMg: 1,
    biotinMcg: 1,
    vitaminAMcg: 1,
    vitaminCMg: 1,
    vitaminKMcg: 1,
    vitaminB12Mcg: 1,
    vitaminB6Mg: 1,
    folateMcg: 1,
    magnesiumMg: 1,
    riboflavinMg: 1,
    niacinMg: 1,
    containsArtificialDyes: false,
    containsArtificialPreservatives: false,
    containsAlcohol: false,
    ...overrides,
  };
}

describe('recomputeAndScheduleNotifications', () => {
  beforeEach(() => {
    mockGetPermissionsAsync.mockReset();
    mockRequestPermissionsAsync.mockReset();
    mockScheduleNotificationAsync.mockReset();
    mockGetAllScheduledNotificationsAsync.mockReset();
    mockCancelScheduledNotificationAsync.mockReset();
    mockedGetDripScheduleDays.mockReset();
    mockGetPermissionsAsync.mockResolvedValue({ granted: true, canAskAgain: true });
    mockScheduleNotificationAsync.mockResolvedValue('mock-notification-id');
    mockGetAllScheduledNotificationsAsync.mockResolvedValue([]);
    mockedGetDripScheduleDays.mockResolvedValue([2, 5, 7, 14]);
  });

  it('does nothing when permission was denied and cannot be re-asked', async () => {
    const database = createDatabase();
    mockGetPermissionsAsync.mockResolvedValue({ granted: false, canAskAgain: false });

    await recomputeAndScheduleNotifications(database);

    expect(mockRequestPermissionsAsync).not.toHaveBeenCalled();
    expect(mockScheduleNotificationAsync).not.toHaveBeenCalled();
  });

  it('requests permission when never asked, and proceeds if granted', async () => {
    const database = createDatabase();
    mockGetPermissionsAsync.mockResolvedValue({ granted: false, canAskAgain: true });
    mockRequestPermissionsAsync.mockResolvedValue({ granted: true });

    await logManualFoodEntry(database, { foodName: 'Banana', mealSlot: 'snack', portionScale: 1, perServingProfile: profile() });
    await recomputeAndScheduleNotifications(database);

    expect(mockRequestPermissionsAsync).toHaveBeenCalled();
    expect(mockScheduleNotificationAsync).toHaveBeenCalled();
  });

  it('schedules a badge-earned notification for a newly-earned badge, and logs it', async () => {
    const database = createDatabase();

    await logManualFoodEntry(database, { foodName: 'Banana', mealSlot: 'snack', portionScale: 1, perServingProfile: profile() });
    await recomputeAndScheduleNotifications(database);

    expect(mockScheduleNotificationAsync).toHaveBeenCalledWith(
      expect.objectContaining({
        content: expect.objectContaining({ title: 'Badge earned!', data: expect.objectContaining({ type: 'badge_earned' }) }),
        trigger: null,
      })
    );
    expect(await hasBeenSent(database, 'badge_earned:logged_in')).toBe(true);
  });

  it('does not re-schedule the same badge on a second run', async () => {
    const database = createDatabase();
    await logManualFoodEntry(database, { foodName: 'Banana', mealSlot: 'snack', portionScale: 1, perServingProfile: profile() });

    await recomputeAndScheduleNotifications(database);
    mockScheduleNotificationAsync.mockClear();
    await recomputeAndScheduleNotifications(database);

    expect(mockScheduleNotificationAsync).not.toHaveBeenCalled();
  });

  it('prescheules future drip thresholds as real OS triggers the same day notification_preferences was just created (zero gap, nothing to anchor further back)', async () => {
    const database = createDatabase();
    mockedGetDripScheduleDays.mockResolvedValue([2, 5]);
    await saveNotificationPreferences(database, {
      weeklyReminderDay: 'sunday',
      weeklyReminderTime: '18:00',
      mealCheckInsEnabled: false,
      mealCheckInGranularity: 'digest',
    });

    // createdAt is "now" (freshly saved) — no threshold is crossed yet
    // (no immediate/catch-up candidate), but both future thresholds
    // should be prescheduled as real DATE triggers so they still fire
    // even if the app is never reopened before they arrive.
    await recomputeAndScheduleNotifications(database);

    const dripCalls = mockScheduleNotificationAsync.mock.calls.filter((call) => call[0].content.data.type === 'drip_gap');
    expect(dripCalls).toHaveLength(2);
    for (const call of dripCalls) {
      expect(call[0].trigger).toEqual(expect.objectContaining({ type: 'date' }));
      expect(call[0].trigger.date.getTime()).toBeGreaterThan(Date.now());
    }
  });

  it('schedules an immediate catch-up drip-gap notification once a past plan has aged past a configured threshold, and prescheules nothing further past the configured schedule', async () => {
    const database = createDatabase();
    mockedGetDripScheduleDays.mockResolvedValue([2, 5]);
    const eightDaysAgo = new Date();
    eightDaysAgo.setDate(eightDaysAgo.getDate() - 8);
    const dateKey = `${eightDaysAgo.getFullYear()}-${String(eightDaysAgo.getMonth() + 1).padStart(2, '0')}-${String(eightDaysAgo.getDate()).padStart(2, '0')}`;
    await setPlannedMeal(database, dateKey, 'breakfast', 'turkey-chili');

    await recomputeAndScheduleNotifications(database);

    // 8 days gap crosses both 2 and 5 — only the largest (5) fires
    // immediately; nothing is left to preschedule since both configured
    // thresholds are already crossed.
    expect(await hasBeenSent(database, `drip_gap:${dateKey}:5`)).toBe(true);
    expect(await hasBeenSent(database, `drip_gap:${dateKey}:2`)).toBe(false);
    const dripCalls = mockScheduleNotificationAsync.mock.calls.filter((call) => call[0].content.data.type === 'drip_gap');
    expect(dripCalls).toHaveLength(1);
    expect(dripCalls[0][0].trigger).toBeNull();
  });

  it('does not schedule any drip-gap notification when the latest plan is still in the future', async () => {
    const database = createDatabase();
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const dateKey = `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, '0')}-${String(tomorrow.getDate()).padStart(2, '0')}`;
    await setPlannedMeal(database, dateKey, 'breakfast', 'turkey-chili');

    await recomputeAndScheduleNotifications(database);

    const scheduledTypes = mockScheduleNotificationAsync.mock.calls.map((call) => call[0].content.data.type);
    expect(scheduledTypes).not.toContain('drip_gap');
  });

  it('cancels stale pending drip-gap notifications whose anchor no longer applies', async () => {
    const database = createDatabase();
    mockedGetDripScheduleDays.mockResolvedValue([2, 5]);
    mockGetAllScheduledNotificationsAsync.mockResolvedValue([
      { identifier: 'stale-1', content: { data: { type: 'drip_gap', dedupeKey: 'drip_gap:2020-01-01:2' } }, trigger: null },
      { identifier: 'not-drip', content: { data: { type: 'weekly_reminder', dedupeKey: 'weekly_reminder:2020-01-01' } }, trigger: null },
    ]);

    // No gap currently exists (no plans, no notification_preferences row),
    // so the current valid drip-gap dedupe-key set is empty — the stale
    // entry from an old anchor should be cancelled; the other type is left alone.
    await recomputeAndScheduleNotifications(database);

    expect(mockCancelScheduledNotificationAsync).toHaveBeenCalledWith('stale-1');
    expect(mockCancelScheduledNotificationAsync).not.toHaveBeenCalledWith('not-drip');
  });

  it('schedules a weekly reminder with content reflecting the upcoming week\'s planned-day count', async () => {
    const database = createDatabase();
    await saveNotificationPreferences(database, {
      weeklyReminderDay: 'sunday',
      weeklyReminderTime: '18:00',
      mealCheckInsEnabled: false,
      mealCheckInGranularity: 'digest',
    });

    await recomputeAndScheduleNotifications(database);

    expect(mockScheduleNotificationAsync).toHaveBeenCalledWith(
      expect.objectContaining({
        content: expect.objectContaining({ data: expect.objectContaining({ type: 'weekly_reminder' }), body: 'Ready to plan next week?' }),
      })
    );
  });

  it('respects the 2/day cap, taking the highest-priority candidates first', async () => {
    const database = createDatabase();
    mockedGetDripScheduleDays.mockResolvedValue([2]);
    // The cap is per target *day*, not per app-open (see notificationLog's
    // getSentCountForDay) — pin the weekly-reminder occurrence to today
    // (today's real weekday, a time that hasn't passed yet) so all 3
    // candidates below genuinely compete for the same day's 2 slots,
    // rather than the weekly-reminder landing on some other day and not
    // competing at all.
    const weekdayNames = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'] as const;
    await saveNotificationPreferences(database, {
      weeklyReminderDay: weekdayNames[new Date().getDay()],
      weeklyReminderTime: '23:59',
      mealCheckInsEnabled: false,
      mealCheckInGranularity: 'digest',
    });
    // A past plan (drip-gap candidate) + favoriting a recipe (a badge)
    // together with today's weekly-reminder candidate makes 3 eligible
    // types; only 2 should be scheduled.
    const eightDaysAgo = new Date();
    eightDaysAgo.setDate(eightDaysAgo.getDate() - 8);
    const dateKey = `${eightDaysAgo.getFullYear()}-${String(eightDaysAgo.getMonth() + 1).padStart(2, '0')}-${String(eightDaysAgo.getDate()).padStart(2, '0')}`;
    await setPlannedMeal(database, dateKey, 'breakfast', 'turkey-chili');
    await setRecipeFavorited(database, 'turkey-chili', true);

    await recomputeAndScheduleNotifications(database);

    expect(await getTodaysSentCount(database)).toBe(2);
    const scheduledTypes = mockScheduleNotificationAsync.mock.calls.map((call) => call[0].content.data.type);
    // badge_earned (cookbook_started) and drip_gap outrank weekly_reminder.
    expect(scheduledTypes.sort()).toEqual(['badge_earned', 'drip_gap']);
  });
});
