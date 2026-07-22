const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const WEEKDAY_FULL = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];
const MONTH_ABBR = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function parseDateKey(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/**
 * Display label for the Tracker's day-strip chips (owner-requested
 * backdated-entry feature, 2026-07-22) — short weekday + day-of-month,
 * same shape as `PlannerScreen.tsx`'s own local `dayLabel`, kept as a
 * separate small copy here rather than shared since the two strips run in
 * opposite time directions and belong to different screens.
 */
export function chipLabel(dateKey: string): { weekday: string; day: string } {
  const date = parseDateKey(dateKey);
  return { weekday: WEEKDAY_SHORT[date.getDay()], day: String(date.getDate()) };
}

/** "Today" / "Yesterday" / full weekday name ("Tuesday") for `dateKey`
 * relative to `todayKey`/`yesterdayKey` — used for the meals card's
 * heading and empty state. */
export function relativeDayLabel(dateKey: string, todayKey: string, yesterdayKey: string): string {
  if (dateKey === todayKey) {
    return 'Today';
  }
  if (dateKey === yesterdayKey) {
    return 'Yesterday';
  }
  return WEEKDAY_FULL[parseDateKey(dateKey).getDay()];
}

/** "Tuesday, Jul 19" — full sentence-style label, used by AddLogEntryScreen's
 * "logging for a past day" banner. */
export function fullDayLabel(dateKey: string): string {
  const date = parseDateKey(dateKey);
  return `${WEEKDAY_FULL[date.getDay()]}, ${MONTH_ABBR[date.getMonth()]} ${date.getDate()}`;
}
