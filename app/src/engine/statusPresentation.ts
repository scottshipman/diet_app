import type { FitStatus } from './types';

/**
 * Shared fit-status label/color, extracted in Phase 5 once a third call
 * site (Tracker, alongside Recipe Detail) needed the exact same mapping —
 * single source of truth for the "3-state pill/dot" component the design
 * guide names in §2.5, so the same status never renders in two different
 * colors on two different screens.
 */
export const STATUS_LABEL: Record<FitStatus, string> = { fits: 'Fits', caution: 'Caution', conflict: 'Conflict' };
export const STATUS_COLOR: Record<FitStatus, string> = { fits: '#2FA84F', caution: '#D97706', conflict: '#DC2626' };
