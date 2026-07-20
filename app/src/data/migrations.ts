import { createTable, schemaMigrations } from '@nozbe/watermelondb/Schema/migrations';

/**
 * v1 -> v2 (Phase 2): adds notification_preferences.
 * v2 -> v3 (Phase 2): adds food_preferences.
 * See schema.ts for both table shapes. Add further migration entries
 * here — not a schema.ts edit in place — for any future released
 * table-shape change.
 * See: https://watermelondb.dev/docs/Advanced/Migrations
 */
export const migrations = schemaMigrations({
  migrations: [
    {
      toVersion: 2,
      steps: [
        createTable({
          name: 'notification_preferences',
          columns: [
            { name: 'weekly_reminder_day', type: 'string' },
            { name: 'weekly_reminder_time', type: 'string' },
            { name: 'meal_check_ins_enabled', type: 'boolean' },
            { name: 'meal_check_in_granularity', type: 'string' },
            { name: 'created_at', type: 'number' },
            { name: 'updated_at', type: 'number' },
          ],
        }),
      ],
    },
    {
      toVersion: 3,
      steps: [
        createTable({
          name: 'food_preferences',
          columns: [
            { name: 'dietary_pattern', type: 'string', isOptional: true },
            { name: 'allergies_json', type: 'string', isOptional: true },
            { name: 'disliked_ingredients_json', type: 'string', isOptional: true },
            { name: 'cooking_time_preference', type: 'string', isOptional: true },
            { name: 'equipment_json', type: 'string', isOptional: true },
            { name: 'created_at', type: 'number' },
            { name: 'updated_at', type: 'number' },
          ],
        }),
      ],
    },
  ],
});
