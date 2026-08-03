import { Database } from '@nozbe/watermelondb';
import SQLiteAdapter from '@nozbe/watermelondb/adapters/sqlite';

import { schema } from './schema';
import { migrations } from './migrations';
import {
  Condition,
  Symptom,
  UserCondition,
  UserSymptom,
  FoodLogEntry,
  NotificationPreferences,
  FoodPreferences,
  PlannedMeal,
  FavoriteRecipe,
  ShoppingListCheck,
  EarnedBadge,
  NotificationLog,
  HealthDataConsent,
  OnboardingCompletion,
} from './models';

const modelClasses = [
  Condition,
  Symptom,
  UserCondition,
  UserSymptom,
  FoodLogEntry,
  NotificationPreferences,
  FoodPreferences,
  PlannedMeal,
  FavoriteRecipe,
  ShoppingListCheck,
  EarnedBadge,
  NotificationLog,
  HealthDataConsent,
  OnboardingCompletion,
];

/**
 * Creates a fresh Database instance. Used once at app startup (see
 * src/data/index.ts) and per-test in Jest — same adapter class works in both:
 * on-device it talks to the native SQLite module via JSI, under Node/Jest it
 * falls back to the better-sqlite3 dev dependency (see WatermelonDB's NodeJS
 * setup docs).
 */
export function createDatabase(dbName?: string, passphrase?: string): Database {
  const adapter = new SQLiteAdapter({
    schema,
    migrations,
    jsi: true,
    dbName,
    passphrase,
    onSetUpError: (error) => {
      // Full error (may include a file path or schema detail) only in dev --
      // stripped in production builds per security review, 2026-08-03.
      if (__DEV__) {
        // eslint-disable-next-line no-console
        console.error('WatermelonDB failed to set up', error);
      } else {
        // eslint-disable-next-line no-console
        console.error('WatermelonDB failed to set up');
      }
    },
  });

  return new Database({
    adapter,
    modelClasses,
  });
}
