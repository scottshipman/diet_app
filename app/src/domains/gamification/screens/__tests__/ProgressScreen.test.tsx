import { render, screen } from '@testing-library/react-native';
import ProgressScreen from '../ProgressScreen';

/**
 * Same pattern as CookbookScreen.test.tsx/TrackerScreen.test.tsx —
 * `useFocusEffect` mocked down to a plain `useEffect`, and
 * `computeGamificationSnapshot` mocked wholesale (its own real-DB
 * behavior is covered by gamificationSnapshot.test.ts) rather than
 * mocking the several data/ calls it internally fans out to.
 */
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useFocusEffect: (effect: () => void) => require('react').useEffect(effect, [effect]),
}));
jest.mock('../../../../data', () => ({ database: {} }));
jest.mock('../../gamificationSnapshot', () => ({
  computeGamificationSnapshot: jest.fn(),
}));

import { computeGamificationSnapshot } from '../../gamificationSnapshot';
import { BADGE_DEFINITIONS } from '../../../../engine/gamification';

const mockedComputeGamificationSnapshot = computeGamificationSnapshot as jest.Mock;

function allBadgesUnearned() {
  return BADGE_DEFINITIONS.map((definition) => ({ definition, earned: false }));
}

describe('ProgressScreen', () => {
  beforeEach(() => {
    mockedComputeGamificationSnapshot.mockReset();
  });

  it('shows level 1 and no active streaks for a brand-new snapshot', async () => {
    mockedComputeGamificationSnapshot.mockResolvedValue({
      dailyTrackingStreak: 0,
      weeklyFullPlanStreak: 0,
      xpTotal: 0,
      level: { level: 1, xpIntoLevel: 0, xpForNextLevel: 100 },
      badges: allBadgesUnearned(),
      justEarnedBadges: [],
    });

    await render(<ProgressScreen />);

    expect(await screen.findByText('Level 1')).toBeOnTheScreen();
    expect(screen.getAllByText('No active streak')).toHaveLength(2);
    expect(screen.getAllByText('Locked')).toHaveLength(BADGE_DEFINITIONS.length);
    expect(screen.queryByText('Badge earned!')).toBeNull();
  });

  it('shows real streak counts and level/XP once earned', async () => {
    mockedComputeGamificationSnapshot.mockResolvedValue({
      dailyTrackingStreak: 5,
      weeklyFullPlanStreak: 1,
      xpTotal: 150,
      level: { level: 2, xpIntoLevel: 50, xpForNextLevel: 200 },
      badges: allBadgesUnearned(),
      justEarnedBadges: [],
    });

    await render(<ProgressScreen />);

    expect(await screen.findByText('Level 2')).toBeOnTheScreen();
    expect(screen.getByText('5 days')).toBeOnTheScreen();
    expect(screen.getByText('1 weeks')).toBeOnTheScreen();
  });

  it('shows an earned badge with its earned date instead of "Locked"', async () => {
    const earnedAt = new Date(2026, 6, 20);
    mockedComputeGamificationSnapshot.mockResolvedValue({
      dailyTrackingStreak: 0,
      weeklyFullPlanStreak: 0,
      xpTotal: 50,
      level: { level: 1, xpIntoLevel: 50, xpForNextLevel: 100 },
      badges: BADGE_DEFINITIONS.map((definition) => ({
        definition,
        earned: definition.id === 'logged_in',
        earnedAt: definition.id === 'logged_in' ? earnedAt : undefined,
      })),
      justEarnedBadges: [],
    });

    await render(<ProgressScreen />);

    expect(await screen.findByText('Logged In')).toBeOnTheScreen();
    expect(screen.getByText(/Earned Jul 20, 2026/)).toBeOnTheScreen();
  });

  it('shows the celebration toast when a badge was just earned this snapshot', async () => {
    const loggedInDefinition = BADGE_DEFINITIONS.find((d) => d.id === 'logged_in')!;
    mockedComputeGamificationSnapshot.mockResolvedValue({
      dailyTrackingStreak: 1,
      weeklyFullPlanStreak: 0,
      xpTotal: 60,
      level: { level: 1, xpIntoLevel: 60, xpForNextLevel: 100 },
      badges: BADGE_DEFINITIONS.map((definition) => ({
        definition,
        earned: definition.id === 'logged_in',
        earnedAt: definition.id === 'logged_in' ? new Date() : undefined,
      })),
      justEarnedBadges: [loggedInDefinition],
    });

    await render(<ProgressScreen />);

    expect(await screen.findByText('Badge earned!')).toBeOnTheScreen();
    expect(screen.getAllByText('Logged In').length).toBeGreaterThan(0);
  });
});
