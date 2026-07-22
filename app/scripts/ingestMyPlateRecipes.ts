/**
 * One-time/periodic ops script — NOT part of the RN app bundle build
 * itself, run by hand to regenerate the bundled recipe corpus. Fetches
 * every recipe listed at https://myplate.food/recipes (an independent
 * archive of USDA's retired MyPlate Kitchen — see app/README.md "MyPlate
 * ingestion notes" for the full provenance/legal context: public-domain
 * federal works, explicitly CC0-marked per each page's own schema.org
 * Recipe JSON-LD `license` field), maps each into this app's `Recipe`
 * shape via app/src/providers/mock/myPlateIngestion.ts, and writes the
 * result to app/src/providers/mock/ingestedRecipes.ts — a generated file,
 * not hand-edited, the same "build artifact" posture as the USDA nutrient
 * snapshot's .sqlite output.
 *
 * Usage:
 *   npx tsx app/scripts/ingestMyPlateRecipes.ts [--limit N] [--concurrency N] [--out path]
 *
 * `--limit` caps how many recipes are fetched (useful for a quick sample
 * run); omit it for the full 1,072-recipe corpus.
 */
import { writeFileSync } from 'node:fs';
import path from 'node:path';

import { mapMyPlateRecipeToRecipe, type MyPlateScrapedRecipe } from '../src/providers/mock/myPlateIngestion';
import type { Recipe } from '../src/providers/RecipeProvider';

const BASE_URL = 'https://myplate.food';
const USER_AGENT = 'diet-app-recipe-ingest/1.0 (+personal project; one-time offline ingestion script)';

interface Args {
  limit?: number;
  concurrency: number;
  out: string;
}

function parseArgs(argv: string[]): Args {
  const args: Args = {
    concurrency: 8,
    out: path.join(__dirname, '../src/providers/mock/ingestedRecipes.ts'),
  };
  for (let i = 0; i < argv.length; i += 1) {
    const flag = argv[i];
    const value = argv[i + 1];
    if (flag === '--limit' && value) {
      args.limit = Number(value);
      i += 1;
    } else if (flag === '--concurrency' && value) {
      args.concurrency = Number(value);
      i += 1;
    } else if (flag === '--out' && value) {
      args.out = value;
      i += 1;
    }
  }
  return args;
}

async function fetchText(url: string): Promise<string> {
  const response = await fetch(url, { headers: { 'User-Agent': USER_AGENT } });
  if (!response.ok) {
    throw new Error(`${url} -> ${response.status} ${response.statusText}`);
  }
  return response.text();
}

/** The `/recipes` listing page renders all 1,072 recipe links on one
 * page — no pagination to walk. */
async function fetchAllSlugs(): Promise<string[]> {
  const html = await fetchText(`${BASE_URL}/recipes`);
  const slugs = new Set<string>();
  const re = /href="\/recipes\/([a-z0-9-]+)"/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(html))) {
    slugs.add(match[1]);
  }
  return [...slugs];
}

interface LdJsonRecipe {
  '@type'?: string;
  recipeCategory?: string;
  recipeInstructions?: { text?: string }[];
}

interface RecipeDataJson {
  slug: string;
  name: string;
  description: string | null;
  yield: string;
  ingredients: { text: string; note: string | null }[];
  nutrition: { key: string; amount: number }[];
}

function extractRecipeDataJson(html: string): RecipeDataJson | null {
  const match = html.match(/<script id="recipe-data"[^>]*>([\s\S]*?)<\/script>/);
  if (!match) {
    return null;
  }
  return JSON.parse(match[1]) as RecipeDataJson;
}

function extractRecipeLdJson(html: string): LdJsonRecipe | null {
  const blocks = html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g);
  for (const block of blocks) {
    try {
      const parsed = JSON.parse(block[1]) as LdJsonRecipe;
      if (parsed['@type'] === 'Recipe') {
        return parsed;
      }
    } catch {
      // Malformed/unrelated block — skip it, keep looking.
    }
  }
  return null;
}

async function scrapeOne(slug: string): Promise<Recipe | null> {
  const html = await fetchText(`${BASE_URL}/recipes/${slug}`);
  const data = extractRecipeDataJson(html);
  const ld = extractRecipeLdJson(html);
  if (!data) {
    console.warn(`  [skip] ${slug}: no #recipe-data block found`);
    return null;
  }

  const scraped: MyPlateScrapedRecipe = {
    slug: data.slug || slug,
    name: data.name,
    // A handful of real pages have a null description (data.description
    // is nullable at runtime even though the site's own type isn't) —
    // Recipe.description is a required string, so default to ''.
    description: data.description ?? '',
    yieldText: data.yield,
    recipeCategory: ld?.recipeCategory ?? null,
    instructions: ld?.recipeInstructions?.map((step) => step.text ?? '').filter(Boolean) ?? [],
    ingredients: data.ingredients,
    nutrition: data.nutrition,
  };

  if (scraped.instructions.length === 0 || scraped.ingredients.length === 0) {
    console.warn(`  [skip] ${slug}: missing instructions or ingredients`);
    return null;
  }

  return mapMyPlateRecipeToRecipe(scraped);
}

async function mapWithConcurrency<T, R>(items: T[], concurrency: number, fn: (item: T, index: number) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let nextIndex = 0;
  async function worker() {
    while (nextIndex < items.length) {
      const current = nextIndex;
      nextIndex += 1;
      results[current] = await fn(items[current], current);
    }
  }
  await Promise.all(Array.from({ length: concurrency }, worker));
  return results;
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));

  console.log('Fetching recipe list from', `${BASE_URL}/recipes`, '...');
  let slugs = await fetchAllSlugs();
  console.log(`Found ${slugs.length} recipe slugs.`);
  if (args.limit) {
    slugs = slugs.slice(0, args.limit);
    console.log(`Limiting to first ${slugs.length} (--limit).`);
  }

  let done = 0;
  const results = await mapWithConcurrency(slugs, args.concurrency, async (slug) => {
    try {
      const recipe = await scrapeOne(slug);
      done += 1;
      if (done % 50 === 0) {
        console.log(`  ...${done}/${slugs.length}`);
      }
      return recipe;
    } catch (error) {
      console.warn(`  [error] ${slug}:`, error instanceof Error ? error.message : error);
      return null;
    }
  });

  const recipes = results.filter((r): r is Recipe => r !== null);
  console.log(`Mapped ${recipes.length}/${slugs.length} recipes successfully.`);

  const mealTypeCounts = recipes.reduce<Record<string, number>>((acc, r) => {
    acc[r.mealType] = (acc[r.mealType] ?? 0) + 1;
    return acc;
  }, {});
  console.log('Meal type distribution:', mealTypeCounts);

  const fileContents = `// AUTO-GENERATED by app/scripts/ingestMyPlateRecipes.ts — do not hand-edit.
// Regenerate via: npx tsx app/scripts/ingestMyPlateRecipes.ts
// Source: https://myplate.food, an independent archive of USDA's retired
// (Jan 2026) MyPlate Kitchen — public-domain federal works, explicitly
// CC0-marked per each recipe page's own schema.org Recipe JSON-LD
// \`license\` field. mealType/dietaryPatterns/allergens/timeBand/equipment
// are inferred heuristically (myPlateIngestion.ts) — MyPlate provides
// none of them natively. See app/README.md "MyPlate ingestion notes".
import type { Recipe } from '../RecipeProvider';

export const INGESTED_RECIPES: Recipe[] = ${JSON.stringify(recipes, null, 2)};
`;

  writeFileSync(args.out, fileContents);
  console.log(`Wrote ${recipes.length} recipes to ${args.out}`);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
