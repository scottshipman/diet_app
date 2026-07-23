import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const mockS3Send = jest.fn();
jest.mock('@aws-sdk/client-s3', () => ({
  S3Client: jest.fn().mockImplementation(() => ({ send: mockS3Send })),
  GetObjectCommand: jest.fn().mockImplementation((input) => input),
}));

import { buildUsdaSnapshot } from '../../services/usdaSnapshotBuilder';
import { __resetUsdaSnapshotCacheForTests } from '../../services/usdaSnapshotStore';
import { handler } from '../usdaSnapshotReader';

const FIXTURE_DIR = path.join(__dirname, '..', '..', 'services', '__tests__', 'fixtures', 'usda-branded-sample');

describe('usdaSnapshotReader handler', () => {
  let workDir: string;
  let snapshotPath: string;

  beforeAll(async () => {
    workDir = mkdtempSync(path.join(tmpdir(), 'usda-snapshot-reader-test-'));
    snapshotPath = path.join(workDir, 'snapshot.sqlite');
    await buildUsdaSnapshot([{ dataDir: FIXTURE_DIR, dataType: 'branded_food' }], snapshotPath);
    process.env.USDA_SNAPSHOT_LOCAL_PATH = snapshotPath;
  });

  afterAll(() => {
    delete process.env.USDA_SNAPSHOT_LOCAL_PATH;
    delete process.env.USDA_SNAPSHOT_S3_BUCKET;
    delete process.env.USDA_SNAPSHOT_S3_KEY;
    __resetUsdaSnapshotCacheForTests();
    rmSync(workDir, { recursive: true, force: true });
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('dispatches "search" to the snapshot and wraps the result as { ok: true }', async () => {
    __resetUsdaSnapshotCacheForTests();
    const response = await handler({ operation: 'search', query: 'Cheddar Crackers' });
    expect(response).toEqual({
      ok: true,
      result: [{ fdcId: 1111111, description: 'Cheddar Cheese Crackers — Acme Snacks' }],
    });
  });

  it('dispatches "detail" to the snapshot and wraps the result as { ok: true }', async () => {
    __resetUsdaSnapshotCacheForTests();
    const response = await handler({ operation: 'detail', fdcId: 1111111 });
    expect(response.ok).toBe(true);
    expect((response as { ok: true; result: { description: string } }).result.description).toBe(
      'Cheddar Cheese Crackers — Acme Snacks',
    );
  });

  it('returns { ok: false } instead of throwing when the snapshot is not mounted', async () => {
    const missingPath = path.join(workDir, 'does-not-exist.sqlite');
    process.env.USDA_SNAPSHOT_LOCAL_PATH = missingPath;
    __resetUsdaSnapshotCacheForTests();

    const response = await handler({ operation: 'search', query: 'anything' });

    expect(response.ok).toBe(false);
    expect((response as { ok: false; message: string }).message).toContain('not mounted');

    process.env.USDA_SNAPSHOT_LOCAL_PATH = snapshotPath;
    __resetUsdaSnapshotCacheForTests();
  });

  it('returns { ok: false } for an unknown operation instead of throwing', async () => {
    const response = await handler({ operation: 'bogus' } as never);
    expect(response.ok).toBe(false);
  });

  describe('"sync" operation', () => {
    const sourceContent = 'fake-sqlite-bytes-from-s3';

    beforeEach(() => {
      process.env.USDA_SNAPSHOT_S3_BUCKET = 'some-bucket';
      process.env.USDA_SNAPSHOT_S3_KEY = 'usda-branded-foods.sqlite';
      process.env.USDA_SNAPSHOT_LOCAL_PATH = path.join(workDir, 'synced-snapshot.sqlite');
    });

    afterEach(() => {
      delete process.env.USDA_SNAPSHOT_S3_BUCKET;
      delete process.env.USDA_SNAPSHOT_S3_KEY;
      process.env.USDA_SNAPSHOT_LOCAL_PATH = snapshotPath;
      __resetUsdaSnapshotCacheForTests();
    });

    it('streams the S3 object onto the target path and leaves no temp file behind', async () => {
      const { Readable } = await import('node:stream');
      mockS3Send.mockResolvedValueOnce({
        Body: Readable.from([Buffer.from(sourceContent)]),
        ContentLength: sourceContent.length,
      });

      const response = await handler({ operation: 'sync' });

      expect(response).toEqual({
        ok: true,
        result: { bytesWritten: sourceContent.length, path: process.env.USDA_SNAPSHOT_LOCAL_PATH },
      });
      expect(existsSync(process.env.USDA_SNAPSHOT_LOCAL_PATH as string)).toBe(true);
      expect(readFileSync(process.env.USDA_SNAPSHOT_LOCAL_PATH as string, 'utf-8')).toBe(sourceContent);
    });

    it('does not overwrite the existing file when the S3 fetch fails partway through', async () => {
      const targetPath = process.env.USDA_SNAPSHOT_LOCAL_PATH as string;
      writeFileSync(targetPath, 'previous-good-snapshot');

      const { Readable } = await import('node:stream');
      mockS3Send.mockResolvedValueOnce({
        Body: Readable.from(
          (async function* () {
            yield Buffer.from('partial-bytes');
            throw new Error('connection reset');
          })(),
        ),
      });

      const response = await handler({ operation: 'sync' });

      expect(response.ok).toBe(false);
      expect(readFileSync(targetPath, 'utf-8')).toBe('previous-good-snapshot');
    });

    it('returns { ok: false } when required env vars are missing', async () => {
      delete process.env.USDA_SNAPSHOT_S3_BUCKET;

      const response = await handler({ operation: 'sync' });

      expect(response.ok).toBe(false);
      expect((response as { ok: false; message: string }).message).toContain('Missing');
    });
  });
});
