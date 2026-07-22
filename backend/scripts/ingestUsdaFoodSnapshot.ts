/**
 * One-time/periodic ops script — NOT part of the deployed Lambda. Run by
 * hand (`npm run ingest:usda --workspace backend`) whenever a fresh USDA
 * snapshot is needed. Downloads + parses USDA's public bulk CSV releases
 * for Branded Foods, Foundation Foods, and SR Legacy into a single SQLite
 * file, then upload that file to the S3 bucket/key configured in
 * infra/lib/backend-stack.ts (USDA_SNAPSHOT_S3_BUCKET/USDA_SNAPSHOT_S3_KEY)
 * for the Lambda to pick up — see usdaClient.ts/usdaSnapshotStore.ts for
 * how it's served, and backend/README.md "USDA snapshot ingestion" for
 * why all three data types are included (owner-confirmed tradeoff,
 * 2026-07-22).
 *
 * SR Legacy is USDA's frozen/final release — it never needs re-fetching
 * once cached (its own dated URL never changes). Branded Foods and
 * Foundation Foods are both refreshed roughly twice a year.
 *
 * Usage:
 *   npx tsx backend/scripts/ingestUsdaFoodSnapshot.ts [--out <path>] [--cache-dir <dir>] [--branded-only]
 *     [--branded-url <zip-url>] [--branded-data-dir <dir>]
 *     [--foundation-url <zip-url>] [--foundation-data-dir <dir>]
 *     [--sr-legacy-url <zip-url>] [--sr-legacy-data-dir <dir>]
 *
 * A `--*-data-dir` flag skips the download/extract step for that one
 * source, building directly from an already-extracted CSV directory
 * (useful for re-building without re-downloading, or for testing against
 * a small sample directory).
 */
import path from 'node:path';

import { buildUsdaSnapshot, type UsdaSnapshotDataType, type UsdaSnapshotSource } from '../src/services/usdaSnapshotBuilder';
import {
  DEFAULT_BRANDED_FOODS_ZIP_URL,
  DEFAULT_FOUNDATION_FOODS_ZIP_URL,
  DEFAULT_SR_LEGACY_ZIP_URL,
  downloadAndExtractUsdaRelease,
} from '../src/services/usdaSnapshotDownload';

interface Args {
  cacheDir: string;
  out: string;
  brandedOnly: boolean;
  brandedUrl: string;
  brandedDataDir?: string;
  foundationUrl: string;
  foundationDataDir?: string;
  srLegacyUrl: string;
  srLegacyDataDir?: string;
}

function parseArgs(argv: string[]): Args {
  const args: Args = {
    cacheDir: path.join(process.cwd(), '.usda-cache'),
    out: path.join(process.cwd(), 'usda-food-snapshot.sqlite'),
    brandedOnly: false,
    brandedUrl: DEFAULT_BRANDED_FOODS_ZIP_URL,
    foundationUrl: DEFAULT_FOUNDATION_FOODS_ZIP_URL,
    srLegacyUrl: DEFAULT_SR_LEGACY_ZIP_URL,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const flag = argv[i];
    if (flag === '--branded-only') {
      args.brandedOnly = true;
      continue;
    }
    const value = argv[i + 1];
    if (value === undefined) {
      throw new Error(`Missing value for ${flag}`);
    }
    switch (flag) {
      case '--cache-dir':
        args.cacheDir = value;
        break;
      case '--out':
        args.out = value;
        break;
      case '--branded-url':
        args.brandedUrl = value;
        break;
      case '--branded-data-dir':
        args.brandedDataDir = value;
        break;
      case '--foundation-url':
        args.foundationUrl = value;
        break;
      case '--foundation-data-dir':
        args.foundationDataDir = value;
        break;
      case '--sr-legacy-url':
        args.srLegacyUrl = value;
        break;
      case '--sr-legacy-data-dir':
        args.srLegacyDataDir = value;
        break;
      default:
        throw new Error(`Unknown argument: ${flag}`);
    }
    i += 1;
  }
  return args;
}

async function resolveSource(
  dataType: UsdaSnapshotDataType,
  dataDir: string | undefined,
  url: string,
  cacheDir: string,
): Promise<UsdaSnapshotSource> {
  const resolvedDir = dataDir ?? (await downloadAndExtractUsdaRelease({ url, cacheDir }));
  return { dataDir: resolvedDir, dataType };
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));

  const sources: UsdaSnapshotSource[] = [
    await resolveSource('branded_food', args.brandedDataDir, args.brandedUrl, args.cacheDir),
  ];
  if (!args.brandedOnly) {
    sources.push(await resolveSource('foundation_food', args.foundationDataDir, args.foundationUrl, args.cacheDir));
    sources.push(await resolveSource('sr_legacy_food', args.srLegacyDataDir, args.srLegacyUrl, args.cacheDir));
  }

  console.log(`Building SQLite snapshot from ${sources.length} source(s) -> ${args.out}`);
  const { foodCount } = await buildUsdaSnapshot(sources, args.out);
  console.log(`Done. ${foodCount} foods written to ${args.out}`);
  console.log(
    'Next: upload this file to the S3 bucket/key configured in infra/lib/backend-stack.ts ' +
      '(USDA_SNAPSHOT_S3_BUCKET/USDA_SNAPSHOT_S3_KEY), e.g.:\n' +
      `  aws s3 cp ${args.out} s3://<bucket>/<key>`,
  );
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
