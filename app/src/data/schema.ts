import { appSchema, tableSchema } from '@nozbe/watermelondb';

/**
 * Table shapes are Phase 1 engineering judgment calls, not spec'd field-by-field
 * in the plans directory (no PRD file is present, only the architecture doc,
 * design guide, and implementation plan). See app/README.md "Schema notes" for
 * the reasoning behind each table. Bump `version` and add a migration (see
 * src/data/migrations.ts) instead of editing existing table shapes in place.
 */
export const schema = appSchema({
  version: 1,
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
    tableSchema({
      name: 'user_symptoms',
      columns: [
        { name: 'symptom_id', type: 'string', isIndexed: true },
        { name: 'severity', type: 'number' },
        { name: 'frequency', type: 'string' },
        { name: 'notes', type: 'string', isOptional: true },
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

    // Provider-shaped cache tables (Phase 4/6). Kept as JSON blobs because the
    // real RecipeProvider/NutrientDataProvider payload shapes aren't finalized
    // yet — avoids a second schema migration once they are.
    tableSchema({
      name: 'recipes_cache',
      columns: [
        { name: 'external_id', type: 'string', isIndexed: true },
        { name: 'name', type: 'string' },
        { name: 'data_json', type: 'string' },
        { name: 'cached_at', type: 'number' },
      ],
    }),
    tableSchema({
      name: 'nutrient_cache',
      columns: [
        { name: 'fdc_id', type: 'string', isIndexed: true },
        { name: 'description', type: 'string' },
        { name: 'data_json', type: 'string' },
        { name: 'cached_at', type: 'number' },
      ],
    }),
  ],
});
