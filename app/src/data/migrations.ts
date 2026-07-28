import { createTable, schemaMigrations, unsafeExecuteSql } from '@nozbe/watermelondb/Schema/migrations';

/**
 * v1 -> v2 (Phase 2): adds notification_preferences.
 * v2 -> v3 (Phase 2): adds food_preferences.
 * v3 -> v4 (Phase 11): adds planned_meals and favorite_recipes.
 * v4 -> v5 (Phase 12): adds shopping_list_checks.
 * v5 -> v6 (2026-07-22): drops recipes_cache and nutrient_cache — both
 * were schema-only scaffolding present since v1 (Phase 4/6, created
 * directly by the original schema, not by a migration), never read or
 * written by any code (confirmed via a full-repo grep before removal;
 * see app/README.md "Schema notes"). `IF EXISTS` is just a defensive
 * no-op guard — migrations never run for a brand-new install anyway
 * (WatermelonDB builds straight from the current schema.ts in that
 * case), only for a device upgrading from an existing v1-v5 database.
 * v6 -> v7 (Phase 14): adds earned_badges.
 * v7 -> v8 (2026-07-24): adds notification_log.
 * v8 -> v9 (2026-07-24): adds health_data_consent (Health Data Collection
 * Consent, MHMDA/SB 370).
 * v9 -> v10 (2026-07-24): drops user_symptoms.severity/frequency/notes —
 * confirmed dead by a full-repo trace (owner-requested check) before
 * removal: evaluateSymptomCorrelations only ever took a symptomId list,
 * red-flag routing keys on symptomId alone, no LLM prompt ever included
 * either field (symptoms are excluded from Bedrock prompts entirely, see
 * backend/src/services/bedrockExplain.ts), and no gamification/badge
 * logic references either. `severity` was itself dead twice over — a
 * value mechanically derived from `frequency` and written on every save,
 * but never read back by anything. See app/README.md "Symptom
 * simplification notes".
 * v10 -> v11 (2026-07-24): adds onboarding_completion — declining Health
 * Data Collection Consent now finishes onboarding without any condition
 * selected, so `hasCompletedOnboarding` needs a second, condition-count-
 * independent signal. See data/onboardingStatus.ts.
 * See schema.ts for all table shapes. Add further migration entries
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
    {
      toVersion: 4,
      steps: [
        createTable({
          name: 'planned_meals',
          columns: [
            { name: 'planned_date', type: 'string', isIndexed: true },
            { name: 'meal_slot', type: 'string' },
            { name: 'recipe_id', type: 'string' },
            { name: 'created_at', type: 'number' },
            { name: 'updated_at', type: 'number' },
          ],
        }),
        createTable({
          name: 'favorite_recipes',
          columns: [
            { name: 'recipe_id', type: 'string', isIndexed: true },
            { name: 'created_at', type: 'number' },
          ],
        }),
      ],
    },
    {
      toVersion: 5,
      steps: [
        createTable({
          name: 'shopping_list_checks',
          columns: [
            { name: 'item_key', type: 'string', isIndexed: true },
            { name: 'created_at', type: 'number' },
          ],
        }),
      ],
    },
    {
      toVersion: 6,
      steps: [
        unsafeExecuteSql('DROP TABLE IF EXISTS recipes_cache;'),
        unsafeExecuteSql('DROP TABLE IF EXISTS nutrient_cache;'),
      ],
    },
    {
      toVersion: 7,
      steps: [
        createTable({
          name: 'earned_badges',
          columns: [
            { name: 'badge_key', type: 'string', isIndexed: true },
            { name: 'created_at', type: 'number' },
          ],
        }),
      ],
    },
    {
      toVersion: 8,
      steps: [
        createTable({
          name: 'notification_log',
          columns: [
            { name: 'notification_type', type: 'string', isIndexed: true },
            { name: 'dedupe_key', type: 'string', isIndexed: true },
            { name: 'sent_at', type: 'number' },
          ],
        }),
      ],
    },
    {
      toVersion: 9,
      steps: [
        createTable({
          name: 'health_data_consent',
          columns: [
            { name: 'granted', type: 'boolean' },
            { name: 'consent_version', type: 'string' },
            { name: 'granted_at', type: 'number', isOptional: true },
            { name: 'created_at', type: 'number' },
            { name: 'updated_at', type: 'number' },
          ],
        }),
      ],
    },
    {
      toVersion: 10,
      steps: [
        unsafeExecuteSql('ALTER TABLE user_symptoms DROP COLUMN severity;'),
        unsafeExecuteSql('ALTER TABLE user_symptoms DROP COLUMN frequency;'),
        unsafeExecuteSql('ALTER TABLE user_symptoms DROP COLUMN notes;'),
      ],
    },
    {
      toVersion: 11,
      steps: [
        createTable({
          name: 'onboarding_completion',
          columns: [{ name: 'created_at', type: 'number' }],
        }),
      ],
    },
  ],
});
