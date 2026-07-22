import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

// Only exercised by the S3-failure test below — the LOCAL_PATH-based
// tests never construct an S3Client at all, so mocking it here doesn't
// affect them.
const mockS3Send = jest.fn();
jest.mock('@aws-sdk/client-s3', () => ({
  S3Client: jest.fn().mockImplementation(() => ({ send: mockS3Send })),
  GetObjectCommand: jest.fn().mockImplementation((input) => input),
}));

import { buildUsdaSnapshot } from '../usdaSnapshotBuilder';
import { __resetUsdaSnapshotCacheForTests, getUsdaSnapshotDb } from '../usdaSnapshotStore';

const LOCAL_TMP_PATH = '/tmp/usda-branded-foods.sqlite';

const FIXTURE_DIR = path.join(__dirname, 'fixtures', 'usda-branded-sample');

describe('getUsdaSnapshotDb', () => {
  let workDir: string;
  let snapshotPath: string;

  beforeAll(async () => {
    workDir = mkdtempSync(path.join(tmpdir(), 'usda-snapshot-store-test-'));
    snapshotPath = path.join(workDir, 'snapshot.sqlite');
    await buildUsdaSnapshot([{ dataDir: FIXTURE_DIR, dataType: 'branded_food' }], snapshotPath);
  });

  afterAll(() => {
    rmSync(workDir, { recursive: true, force: true });
  });

  afterEach(() => {
    __resetUsdaSnapshotCacheForTests();
    delete process.env.USDA_SNAPSHOT_LOCAL_PATH;
    delete process.env.USDA_SNAPSHOT_S3_BUCKET;
    delete process.env.USDA_SNAPSHOT_S3_KEY;
  });

  it('returns null when nothing is configured (live-API fallback)', async () => {
    expect(await getUsdaSnapshotDb()).toBeNull();
  });

  it('returns null when USDA_SNAPSHOT_LOCAL_PATH points at a file that does not exist', async () => {
    process.env.USDA_SNAPSHOT_LOCAL_PATH = path.join(workDir, 'does-not-exist.sqlite');
    expect(await getUsdaSnapshotDb()).toBeNull();
  });

  it('opens a real snapshot from USDA_SNAPSHOT_LOCAL_PATH and caches it across calls', async () => {
    process.env.USDA_SNAPSHOT_LOCAL_PATH = snapshotPath;

    const db = await getUsdaSnapshotDb();
    expect(db).not.toBeNull();
    const row = db?.prepare('SELECT COUNT(*) as c FROM foods').get() as { c: number };
    expect(row.c).toBe(2);

    const dbAgain = await getUsdaSnapshotDb();
    expect(dbAgain).toBe(db);
  });

  it('falls back to null (live API) when the bucket/key are configured but the object is missing, rather than throwing', async () => {
    // Regression test for the real 502 hit in prod (2026-07-22): infra was
    // deployed with USDA_SNAPSHOT_S3_BUCKET/KEY set before any snapshot
    // had actually been uploaded, and an unhandled S3 "NoSuchKey" was
    // crashing every /usda/* request instead of degrading gracefully.
    if (existsSync(LOCAL_TMP_PATH)) {
      rmSync(LOCAL_TMP_PATH);
    }
    mockS3Send.mockRejectedValueOnce(new Error('NoSuchKey: The specified key does not exist.'));
    process.env.USDA_SNAPSHOT_S3_BUCKET = 'some-bucket';
    process.env.USDA_SNAPSHOT_S3_KEY = 'usda-branded-foods.sqlite';

    await expect(getUsdaSnapshotDb()).resolves.toBeNull();
  });
});
