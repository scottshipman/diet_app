import { createDatabase } from '../database';
import type Condition from '../models/Condition';

describe('WatermelonDB schema', () => {
  it('writes a condition and reads it back', async () => {
    // No dbName -> in-memory only, isolated per test run.
    const database = createDatabase();

    const created = await database.write(async () => {
      return database.get<Condition>('conditions').create((condition) => {
        condition.externalId = 'ckd';
        condition.name = 'Chronic Kidney Disease';
        condition.contentVersion = 1;
      });
    });

    const fetched = await database.get<Condition>('conditions').find(created.id);

    expect(fetched.externalId).toBe('ckd');
    expect(fetched.name).toBe('Chronic Kidney Disease');
    expect(fetched.contentVersion).toBe(1);
  });

  it('has every table from the architectural decisions', async () => {
    const database = createDatabase();
    const tableNames = [
      'conditions',
      'symptoms',
      'user_conditions',
      'user_symptoms',
      'food_log',
      'recipes_cache',
      'nutrient_cache',
    ];

    for (const tableName of tableNames) {
      await expect(database.get(tableName).query().fetch()).resolves.toEqual([]);
    }
  });
});
