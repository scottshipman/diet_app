import { createDatabase } from './database';

/** Single app-wide Database instance, created once at import time. */
export const database = createDatabase('dietapp');

export * from './models';
