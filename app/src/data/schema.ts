import { appSchema, tableSchema } from '@nozbe/watermelondb';

/**
 * Table shapes are Phase 1 engineering judgment calls, not spec'd field-by-field
 * in the plans directory (no PRD file is present, only the architecture doc,
 * design guide, and implementation plan). See app/README.md "Schema notes" for
 * the reasoning behind each table. Bump `version` and add a migration (see
 * src/data/migrations.ts) instead of editing existing table shapes in place.
 */
export const schema = appSchema({
  version: 11,
  tables: [
    // Reference/catalog tables mirroring the bundled condition-rules and
    // symptom-nutrient JSON (src/content) into queryable local rows.
    tableSchema({
      name: 'conditions',
      columns: [
        { name: 'external_id', type: 'string', isIndexed: true },
        { name: 'name', type: 'string' },
        { name: 'content_version', type: 'number' },
      ],
    }),
    tableSchema({
      name: 'symptoms',
      columns: [
        { name: 'external_id', type: 'string', isIndexed: true },
        { name: 'name', type: 'string' },
        { name: 'content_version', type: 'number' },
      ],
    }),

    // User's actual selections, distinct from the catalog above.
    tableSchema({
      name: 'user_conditions',
      columns: [
        { name: 'condition_id', type: 'string', isIndexed: true },
        { name: 'priority', type: 'number' },
        { name: 'notes', type: 'string', isOptional: true },
        { name: 'created_at', type: 'number' },
        { name: 'updated_at', type: 'number' },
      ],
    }),
    // severity/frequency/notes dropped in schema v10 (2026-07-24) —
    // confirmed dead, never read by evaluateSymptomCorrelations, red-flag
    // routing, any LLM prompt, or gamification. See migrations.ts's v10
    // entry and app/README.md "Symptom simplification notes".
    tableSchema({
      name: 'user_symptoms',
      columns: [
        { name: 'symptom_id', type: 'string', isIndexed: true },
        { name: 'logged_at', type: 'number' },
        { name: 'created_at', type: 'number' },
        { name: 'updated_at', type: 'number' },
      ],
    }),

    // Tracker entries (Phase 5). `nutrient_snapshot_json` freezes the nutrient
    // profile at log time so a later USDA data refresh can't retroactively
    // change a day's historical totals.
    tableSchema({
      name: 'food_log',
      columns: [
        { name: 'logged_at', type: 'number', isIndexed: true },
        { name: 'meal_slot', type: 'string' },
        { name: 'source', type: 'string' },
        { name: 'recipe_id', type: 'string', isOptional: true },
        { name: 'food_description', type: 'string', isOptional: true },
        { name: 'portion_scale', type: 'number' },
        { name: 'nutrient_snapshot_json', type: 'string' },
        { name: 'created_at', type: 'number' },
        { name: 'updated_at', type: 'number' },
      ],
    }),

    // Singleton table (Phase 2, v2): at most one row. No hardcoded default
    // for the weekly reminder day/time, per the design guide's explicit
    // "user-configurable, no default" requirement — the row simply doesn't
    // exist until onboarding's notification-preferences step writes it.
    tableSchema({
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

    // Singleton table (Phase 2, v3). Every field is optional/skippable —
    // unlike notification_preferences, nothing here has a "no default"
    // requirement in the design guide, so the whole step is skippable.
    // Array-valued fields (allergies/dislikedIngredients/equipment) use
    // WatermelonDB's @json field decorator (see the model) rather than
    // hand-rolled JSON.stringify/parse.
    tableSchema({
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

    // Phase 11 (v4). One row per filled (planned_date, meal_slot) grid
    // cell — `planned_date` is a day-granularity 'YYYY-MM-DD' string, not
    // an epoch timestamp like food_log's `logged_at`, since a plan has no
    // time-of-day (the meal_slot itself is the time granularity).
    // Re-planning an already-filled slot overwrites its row rather than
    // stacking history — a plan is current-state, not a log.
    tableSchema({
      name: 'planned_meals',
      columns: [
        { name: 'planned_date', type: 'string', isIndexed: true },
        { name: 'meal_slot', type: 'string' },
        { name: 'recipe_id', type: 'string' },
        { name: 'created_at', type: 'number' },
        { name: 'updated_at', type: 'number' },
      ],
    }),

    // Phase 11 (v4). A plain toggle, not a rated/annotated save — at most
    // one row per recipe_id.
    tableSchema({
      name: 'favorite_recipes',
      columns: [
        { name: 'recipe_id', type: 'string', isIndexed: true },
        { name: 'created_at', type: 'number' },
      ],
    }),

    // Phase 12 (v5). Persisted "Generate shopping list" checkbox state.
    // Presence-based like favorite_recipes (no boolean column) — a row
    // means checked. Keyed by item_key = `${name}|${unit}` (normalized
    // lowercase/trimmed, see engine/shoppingList.ts's shoppingListItemKey),
    // not by recipe or date, since the shopping list is one working list
    // for the visible week, not per-recipe. Per the owner's explicit
    // decision, checks persist until manually cleared ("Clear checked
    // items") — never auto-cleared on regenerate or refocus.
    tableSchema({
      name: 'shopping_list_checks',
      columns: [
        { name: 'item_key', type: 'string', isIndexed: true },
        { name: 'created_at', type: 'number' },
      ],
    }),

    // Phase 14 (v7). Permanent-once-earned badges — the one piece of
    // gamification state that must be stored rather than computed live
    // (streaks/XP/level are all derived at render time from food_log/
    // planned_meals/favorite_recipes; a badge must stay earned even after
    // the streak/count that earned it later drops, so it can't be
    // re-derived the same way). Presence-based like favorite_recipes/
    // shopping_list_checks — at most one row per badge_key.
    tableSchema({
      name: 'earned_badges',
      columns: [
        { name: 'badge_key', type: 'string', isIndexed: true },
        { name: 'created_at', type: 'number' },
      ],
    }),

    // Notifications (v8). One row per local notification actually
    // scheduled — backs both the owner-specified 2/day cap (count rows
    // with `sent_at` inside today's local range) and per-instance dedup
    // (has this exact drip threshold/badge/week already fired? — see
    // `notification_type`/`dedupe_key`'s doc comment in
    // domains/notifications/notificationScheduler.ts for the exact key
    // shapes used per type). `sent_at` is the *scheduled* fire time, not
    // necessarily "already delivered" — the weekly-reminder/meal-check-in
    // types are scheduled ahead for a future clock time, and are logged
    // the moment they're scheduled so the cap counts what will land today,
    // not just what already has.
    tableSchema({
      name: 'notification_log',
      columns: [
        { name: 'notification_type', type: 'string', isIndexed: true },
        { name: 'dedupe_key', type: 'string', isIndexed: true },
        { name: 'sent_at', type: 'number' },
      ],
    }),

    // Health Data Collection Consent (v9). Singleton — at most one row.
    // Washington's My Health My Data Act and Nevada SB 370 require
    // explicit, separate consent before collecting consumer health data
    // (condition/symptom selections both qualify); a bundled Terms/
    // Privacy checkbox doesn't satisfy that. `granted` toggles false on
    // revoke rather than deleting the row, so `granted_at` survives as a
    // true "last granted" record even across a revoke/re-grant cycle —
    // `updated_at` (from WatermelonDB's own bookkeeping) already covers
    // "when did this row last change" for either direction.
    tableSchema({
      name: 'health_data_consent',
      columns: [
        { name: 'granted', type: 'boolean' },
        { name: 'consent_version', type: 'string' },
        { name: 'granted_at', type: 'number', isOptional: true },
        { name: 'created_at', type: 'number' },
        { name: 'updated_at', type: 'number' },
      ],
    }),

    // Onboarding completion flag (v11, 2026-07-24). Presence-based
    // singleton, same pattern as favorite_recipes/shopping_list_checks —
    // a row means "the user has reached Summary and tapped Finish at
    // least once." Written regardless of whether any condition was ever
    // selected. Needed once declining Health Data Collection Consent
    // became a way to finish onboarding with zero conditions (see
    // OnboardingStack.tsx): `hasCompletedOnboarding`'s original
    // "at least one active condition" check alone would otherwise send
    // that user back to Welcome on every relaunch, forever. See
    // data/onboardingStatus.ts.
    tableSchema({
      name: 'onboarding_completion',
      columns: [{ name: 'created_at', type: 'number' }],
    }),
  ],
});
