import { createWriteStream, existsSync } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { DatabaseSync } from 'node:sqlite';
import { GetObjectCommand, S3Client } from '@aws-sdk/client-s3';

const LOCAL_TMP_PATH = '/tmp/usda-branded-foods.sqlite';

// Cached across warm Lambda invocations within the same container —
// `undefined` means "not yet resolved", `null` means "resolved to
// unavailable, fall back to live FDC calls".
let cachedDb: DatabaseSync | null | undefined;

/**
 * Resolves the local snapshot database, downloading it from S3 into
 * `/tmp` on first use within a container if needed (Lambda's writable
 * ephemeral storage — see infra/lib/backend-stack.ts for its size).
 * Cached at module scope so a warm container only pays the S3 fetch once,
 * not per request.
 *
 * `USDA_SNAPSHOT_LOCAL_PATH` is the primary knob for local dev/testing —
 * point it straight at a snapshot file on disk and skip S3 entirely.
 * `USDA_SNAPSHOT_S3_BUCKET`/`USDA_SNAPSHOT_S3_KEY` are what the deployed
 * Lambda actually uses. Neither set → returns null, and usdaClient.ts
 * falls back to the live FoodData Central API, so this can be deployed
 * before the snapshot itself has been built/uploaded without breaking
 * anything.
 */
export async function getUsdaSnapshotDb(): Promise<DatabaseSync | null> {
  if (cachedDb !== undefined) {
    return cachedDb;
  }

  const localPath = process.env.USDA_SNAPSHOT_LOCAL_PATH;
  if (localPath) {
    cachedDb = existsSync(localPath) ? new DatabaseSync(localPath, { readOnly: true }) : null;
    return cachedDb;
  }

  const bucket = process.env.USDA_SNAPSHOT_S3_BUCKET;
  const key = process.env.USDA_SNAPSHOT_S3_KEY;
  if (!bucket || !key) {
    cachedDb = null;
    return cachedDb;
  }

  if (!existsSync(LOCAL_TMP_PATH)) {
    try {
      const client = new S3Client({});
      const response = await client.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
      if (!response.Body) {
        throw new Error(`USDA snapshot S3 object s3://${bucket}/${key} has no body`);
      }
      await pipeline(response.Body as NodeJS.ReadableStream, createWriteStream(LOCAL_TMP_PATH));
    } catch (error) {
      // Bucket/key configured but the object isn't there yet (the normal
      // state between "infra deployed" and "first real ingestion run
      // uploaded a snapshot") or some other S3/network failure — fall
      // back to the live API for this request rather than failing every
      // /usda/* call outright.
      console.warn(
        `USDA snapshot unavailable at s3://${bucket}/${key}, falling back to live API:`,
        error instanceof Error ? error.message : error,
      );
      cachedDb = null;
      return cachedDb;
    }
  }

  cachedDb = new DatabaseSync(LOCAL_TMP_PATH, { readOnly: true });
  return cachedDb;
}

/** Test-only: clears the module-level cache so each test can reconfigure env vars. */
export function __resetUsdaSnapshotCacheForTests(): void {
  cachedDb?.close();
  cachedDb = undefined;
}
