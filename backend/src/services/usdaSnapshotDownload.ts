import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';

/**
 * USDA republishes Branded Foods and Foundation Foods roughly twice a
 * year (April/October) at dated URLs — bump these when re-running the
 * ingestion after a new release; current links live at
 * https://fdc.nal.usda.gov/download-datasets.html. SR Legacy is USDA's
 * frozen/final release (its own page says it "will not be updated") —
 * this URL never needs bumping. Bulk downloads need no API key (unlike
 * the live search/detail endpoints in usdaClient.ts, which this snapshot
 * replaces at request time).
 */
export const DEFAULT_BRANDED_FOODS_ZIP_URL =
  'https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_branded_food_csv_2026-04-30.zip';
export const DEFAULT_FOUNDATION_FOODS_ZIP_URL =
  'https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_foundation_food_csv_2025-12-18.zip';
export const DEFAULT_SR_LEGACY_ZIP_URL =
  'https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_sr_legacy_food_csv_2018-04.zip';

export interface DownloadOptions {
  url: string;
  cacheDir: string;
}

/**
 * Downloads + unzips a USDA FoodData Central CSV release into a
 * subdirectory of `cacheDir` named after the zip file, skipping the
 * download/extract if already present so re-running the ingestion script
 * during development doesn't re-pull the same release every time. Shells
 * out to `curl`/`unzip` (present on virtually every dev/CI unix box)
 * rather than adding a zip/HTTP-client dependency for a script only the
 * app owner runs occasionally. Shared by all three USDA data types this
 * app ingests — only the URL differs.
 */
export async function downloadAndExtractUsdaRelease(options: DownloadOptions): Promise<string> {
  const { url } = options;
  mkdirSync(options.cacheDir, { recursive: true });
  const zipName = path.basename(url);
  const zipPath = path.join(options.cacheDir, zipName);
  const extractDir = path.join(options.cacheDir, `extracted-${zipName.replace(/\.zip$/, '')}`);

  if (!existsSync(zipPath)) {
    console.log(`Downloading ${url} ...`);
    execFileSync('curl', ['-L', '--fail', '-o', zipPath, url], { stdio: 'inherit' });
  } else {
    console.log(`Using cached download at ${zipPath}`);
  }

  if (!existsSync(extractDir)) {
    mkdirSync(extractDir, { recursive: true });
    console.log(`Extracting ${zipPath} ...`);
    execFileSync('unzip', ['-o', zipPath, '-d', extractDir], { stdio: 'inherit' });
  } else {
    console.log(`Using cached extraction at ${extractDir}`);
  }

  return extractDir;
}
