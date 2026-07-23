import { render, screen, fireEvent, waitFor } from '@testing-library/react-native';
import NotificationPreferencesForm from '../NotificationPreferencesForm';

jest.mock('../../../../data', () => ({ database: {} }));
jest.mock('../../../../data/notificationPreferences');
// Same reasoning as RootNavigator.test.tsx's mock of this module — it
// transitively imports expo-notifications/signedFetch, which throws at
// import time without real app.json expo.extra config under jest.
jest.mock('../../../notifications/notificationScheduler', () => ({
  recomputeAndScheduleNotifications: jest.fn(),
}));

import { getNotificationPreferences, saveNotificationPreferences } from '../../../../data/notificationPreferences';

const mockedGet = getNotificationPreferences as jest.Mock;
const mockedSave = saveNotificationPreferences as jest.Mock;

describe('NotificationPreferencesForm', () => {
  beforeEach(() => {
    mockedGet.mockReset();
    mockedSave.mockReset();
    mockedSave.mockResolvedValue(undefined);
  });

  it('loads existing preferences and pre-selects them', async () => {
    mockedGet.mockResolvedValue({
      weeklyReminderDay: 'wednesday',
      weeklyReminderTime: '18:00',
      mealCheckInsEnabled: true,
      mealCheckInGranularity: 'per_meal',
    });
    await render(<NotificationPreferencesForm onComplete={jest.fn()} submitLabel="Next" />);

    expect(await screen.findByText('Meal check-in prompts: On')).toBeOnTheScreen();
    expect(screen.getByText('Each meal separately')).toBeOnTheScreen();
  });

  it('the submit button is disabled until both a day and time are chosen (no default, per the design guide)', async () => {
    mockedGet.mockResolvedValue(null);
    const onComplete = jest.fn();
    await render(<NotificationPreferencesForm onComplete={onComplete} submitLabel="Next" />);
    await screen.findByText('Notifications');

    await fireEvent.press(screen.getByText('Next'));
    expect(onComplete).not.toHaveBeenCalled();
    expect(screen.getByText('Pick a day and time for the weekly reminder to continue.')).toBeOnTheScreen();
  });

  it('enables submit once a day and time are both selected, and saves them', async () => {
    mockedGet.mockResolvedValue(null);
    const onComplete = jest.fn();
    await render(<NotificationPreferencesForm onComplete={onComplete} submitLabel="Next" />);
    await screen.findByText('Notifications');

    await fireEvent.press(screen.getByText('Sun'));
    await fireEvent.press(screen.getByText('Evening (6:00 PM)'));
    await fireEvent.press(screen.getByText('Next'));

    await waitFor(() =>
      expect(mockedSave).toHaveBeenCalledWith(
        {},
        {
          weeklyReminderDay: 'sunday',
          weeklyReminderTime: '18:00',
          mealCheckInsEnabled: false,
          mealCheckInGranularity: 'digest',
        }
      )
    );
    expect(onComplete).toHaveBeenCalled();
  });

  it('only shows granularity options once meal check-ins are toggled on, defaulting to digest', async () => {
    mockedGet.mockResolvedValue(null);
    await render(<NotificationPreferencesForm onComplete={jest.fn()} submitLabel="Next" />);
    await screen.findByText('Notifications');

    expect(screen.queryByText('Once a day (digest)')).toBeNull();

    await fireEvent.press(screen.getByText('Meal check-in prompts: Off'));

    expect(await screen.findByText('Meal check-in prompts: On')).toBeOnTheScreen();
    expect(screen.getByText('Once a day (digest)')).toBeOnTheScreen();
    expect(screen.getByText('Each meal separately')).toBeOnTheScreen();
  });

  it('saves the chosen granularity when meal check-ins are enabled and per-meal is picked', async () => {
    mockedGet.mockResolvedValue(null);
    await render(<NotificationPreferencesForm onComplete={jest.fn()} submitLabel="Next" />);
    await screen.findByText('Notifications');

    await fireEvent.press(screen.getByText('Mon'));
    await fireEvent.press(screen.getByText('Morning (8:00 AM)'));
    await fireEvent.press(screen.getByText('Meal check-in prompts: Off'));
    await fireEvent.press(screen.getByText('Each meal separately'));
    await fireEvent.press(screen.getByText('Next'));

    await waitFor(() =>
      expect(mockedSave).toHaveBeenCalledWith(
        {},
        {
          weeklyReminderDay: 'monday',
          weeklyReminderTime: '08:00',
          mealCheckInsEnabled: true,
          mealCheckInGranularity: 'per_meal',
        }
      )
    );
  });
});
