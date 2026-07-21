/**
 * Heuristic keyword match against a Branded Food's free-text ingredient
 * list — the only signal USDA FDC exposes for these three flags; there is
 * no structured field for any of them. Per owner-confirmed decision
 * (Phase 6): approximate via keyword matching rather than defaulting false
 * or excluding these foods from results, with the explicit accepted
 * tradeoff that a false negative here (a missed keyword, an alternate or
 * brand-specific ingredient name) means a genuinely non-fitting food could
 * evaluate as "fits" when a FlagRule governs it. Keep this list easy to
 * extend as gaps are found in real use — it is deliberately not exhaustive.
 */
const ARTIFICIAL_DYE_KEYWORDS = [
  'fd&c',
  'fd & c',
  'red 40',
  'red #40',
  'red no. 40',
  'yellow 5',
  'yellow #5',
  'yellow no. 5',
  'yellow 6',
  'yellow #6',
  'yellow no. 6',
  'blue 1',
  'blue #1',
  'blue no. 1',
  'blue 2',
  'blue #2',
  'blue no. 2',
  'green 3',
  'citrus red',
  'artificial color',
  'artificial colour',
  'artificial coloring',
  'artificial colouring',
];

const ARTIFICIAL_PRESERVATIVE_KEYWORDS = [
  'bha',
  'bht',
  'tbhq',
  'sodium benzoate',
  'potassium benzoate',
  'sodium nitrite',
  'sodium nitrate',
  'potassium sorbate',
  'sodium metabisulfite',
  'potassium metabisulfite',
  'sulfite',
  'sulphite',
  'sulfur dioxide',
  'propyl gallate',
  'calcium propionate',
  'edta',
];

const ALCOHOL_KEYWORDS = [
  'alcohol',
  'ethanol',
  'wine',
  'beer',
  'rum',
  'whiskey',
  'whisky',
  'bourbon',
  'brandy',
  'liqueur',
  'vodka',
  'champagne',
];

function matchesAny(ingredientsLower: string, keywords: string[]): boolean {
  return keywords.some((keyword) => ingredientsLower.includes(keyword));
}

export interface IngredientFlags {
  containsArtificialDyes: boolean;
  containsArtificialPreservatives: boolean;
  containsAlcohol: boolean;
}

/**
 * `ingredients` is USDA Branded Foods' raw label ingredient text. Absent
 * text (a Branded item with no ingredient list on file) means every flag
 * defaults false — a real data limitation, not a confirmed absence.
 */
export function inferIngredientFlags(ingredients: string | null | undefined): IngredientFlags {
  const normalized = (ingredients ?? '').toLowerCase();
  return {
    containsArtificialDyes: matchesAny(normalized, ARTIFICIAL_DYE_KEYWORDS),
    containsArtificialPreservatives: matchesAny(normalized, ARTIFICIAL_PRESERVATIVE_KEYWORDS),
    containsAlcohol: matchesAny(normalized, ALCOHOL_KEYWORDS),
  };
}
