import { createWriteStream, renameSync } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { GetObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getUsdaFoodDetailFromSnapshot, searchUsdaFoodsFromSnapshot } from '../services/usdaClient';
import { getUsdaSnapshotDb } from '../services/usdaSnapshotStore';

export type UsdaSnapshotReaderEvent =
  | { operation: 'search'; query: string }
  | { operation: 'detail'; fdcId: number }
  | { operation: 'sync' };

interface UsdaSnapshotReaderSuccess<T> {
  ok: true;
  result: T;
}
interface UsdaSnapshotReaderFailure {
  ok: false;
  message: string;
}
type UsdaSnapshotReaderResult<T> = UsdaSnapshotReaderSuccess<T> | UsdaSnapshotReaderFailure;

/**
 * Phase 13's EFS-attached Lambda. VPC-attached, EFS access point mounted,
 * no internet egress of any kind — see infra/lib/backend-stack.ts. Invoked
 * directly (no API Gateway route) by two callers:
 *
 * - The existing `diet-app-api-handler`, synchronously, for `search`/
 *   `detail` — see usdaClient.ts's `searchUsdaFoods`/`getUsdaFoodDetail`.
 * - A developer's own AWS CLI credentials, manually via `aws lambda
 *   invoke`, for `sync` — see infra/README.md's runbook. Only IAM (not this
 *   payload) gates who can call this function at all: the api-handler's
 *   role is never granted permission to send `sync`-shaped payloads
 *   because it's not what its code sends, and a `sync` invocation requires
 *   the same AWS-account-level trust already needed for the `aws s3 cp`
 *   upload step this replaces the tail end of.
 */
export const handler = async (event: UsdaSnapshotReaderEvent): Promise<UsdaSnapshotReaderResult<unknown>> => {
  try {
    switch (event.operation) {
      case 'search':
        return { ok: true, result: await handleSearch(event.query) };
      case 'detail':
        return { ok: true, result: await handleDetail(event.fdcId) };
      case 'sync':
        return { ok: true, result: await handleSync() };
      default:
        return { ok: false, message: `Unknown operation: ${JSON.stringify(event)}` };
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error('usdaSnapshotReader error', { operation: (event as { operation?: string })?.operation, message });
    return { ok: false, message };
  }
};

async function handleSearch(query: string) {
  const db = await getUsdaSnapshotDb();
  if (!db) {
    throw new Error('USDA snapshot not mounted (EFS file missing — has `sync` been run yet?)');
  }
  return searchUsdaFoodsFromSnapshot(db, query);
}

async function handleDetail(fdcId: number) {
  const db = await getUsdaSnapshotDb();
  if (!db) {
    throw new Error('USDA snapshot not mounted (EFS file missing — has `sync` been run yet?)');
  }
  return getUsdaFoodDetailFromSnapshot(db, fdcId);
}

/**
 * Copies the snapshot from S3 onto the EFS mount. Streams into a temp file
 * alongside the real one, then atomically renames it into place — anything
 * with the old file already open (this container's own cached DB handle,
 * or another warm container mid-request) keeps reading the old inode's
 * content until it's recycled; nothing ever observes a half-written file.
 * A later cold start (or container recycle) is what actually picks up the
 * new data, same "next cold-started invocation picks it up" behavior this
 * app has always documented for snapshot refreshes.
 */
async function handleSync(): Promise<{ bytesWritten: number; path: string }> {
  const bucket = process.env.USDA_SNAPSHOT_S3_BUCKET;
  const key = process.env.USDA_SNAPSHOT_S3_KEY;
  const finalPath = process.env.USDA_SNAPSHOT_LOCAL_PATH;
  if (!bucket || !key || !finalPath) {
    throw new Error('Missing USDA_SNAPSHOT_S3_BUCKET/USDA_SNAPSHOT_S3_KEY/USDA_SNAPSHOT_LOCAL_PATH env configuration');
  }

  const tmpPath = `${finalPath}.sync-${process.hrtime.bigint()}.tmp`;
  const client = new S3Client({});
  const response = await client.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
  if (!response.Body) {
    throw new Error(`USDA snapshot S3 object s3://${bucket}/${key} has no body`);
  }

  await pipeline(response.Body as NodeJS.ReadableStream, createWriteStream(tmpPath));
  renameSync(tmpPath, finalPath);

  return { bytesWritten: response.ContentLength ?? 0, path: finalPath };
}
