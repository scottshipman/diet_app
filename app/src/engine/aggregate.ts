import type { MacroBreakdown, NutrientProfile } from './types';

/**
 * A profile with every numeric field at zero and every flag false — the
 * identity element for `sumNutrientProfiles`, and a safe "no entries yet"
 * display value for the Tracker.
 */
export const EMPTY_NUTRIENT_PROFILE: NutrientProfile = {
  calories: 0,
  sodiumMg: 0,
  potassiumMg: 0,
  phosphorusMg: 0,
  saturatedFatG: 0,
  transFatG: 0,
  addedSugarG: 0,
  fiberG: 0,
  proteinG: 0,
  omega3G: 0,
  carbsG: 0,
  fatG: 0,
  ironMg: 0,
  vitaminDMcg: 0,
  calciumMg: 0,
  zincMg: 0,
  biotinMcg: 0,
  vitaminAMcg: 0,
  vitaminCMg: 0,
  vitaminKMcg: 0,
  vitaminB12Mcg: 0,
  vitaminB6Mg: 0,
  folateMcg: 0,
  magnesiumMg: 0,
  riboflavinMg: 0,
  niacinMg: 0,
  containsArtificialDyes: false,
  containsArtificialPreservatives: false,
  containsAlcohol: false,
};

/**
 * Sums every numeric field and ORs every boolean flag across a list of
 * profiles. Used to turn a day's (or week's) individual `food_log` entries
 * into the single aggregated `NutrientProfile` the Phase 3 evaluator
 * already knows how to evaluate — the evaluator itself needs no changes to
 * work on a daily/weekly total, per the architecture doc's design.
 */
export function sumNutrientProfiles(profiles: NutrientProfile[]): NutrientProfile {
  return profiles.reduce<NutrientProfile>((total, profile) => ({
    calories: total.calories + profile.calories,
    sodiumMg: total.sodiumMg + profile.sodiumMg,
    potassiumMg: total.potassiumMg + profile.potassiumMg,
    phosphorusMg: total.phosphorusMg + profile.phosphorusMg,
    saturatedFatG: total.saturatedFatG + profile.saturatedFatG,
    transFatG: total.transFatG + profile.transFatG,
    addedSugarG: total.addedSugarG + profile.addedSugarG,
    fiberG: total.fiberG + profile.fiberG,
    proteinG: total.proteinG + profile.proteinG,
    omega3G: total.omega3G + profile.omega3G,
    carbsG: total.carbsG + profile.carbsG,
    fatG: total.fatG + profile.fatG,
    ironMg: total.ironMg + profile.ironMg,
    vitaminDMcg: total.vitaminDMcg + profile.vitaminDMcg,
    calciumMg: total.calciumMg + profile.calciumMg,
    zincMg: total.zincMg + profile.zincMg,
    biotinMcg: total.biotinMcg + profile.biotinMcg,
    vitaminAMcg: total.vitaminAMcg + profile.vitaminAMcg,
    vitaminCMg: total.vitaminCMg + profile.vitaminCMg,
    vitaminKMcg: total.vitaminKMcg + profile.vitaminKMcg,
    vitaminB12Mcg: total.vitaminB12Mcg + profile.vitaminB12Mcg,
    vitaminB6Mg: total.vitaminB6Mg + profile.vitaminB6Mg,
    folateMcg: total.folateMcg + profile.folateMcg,
    magnesiumMg: total.magnesiumMg + profile.magnesiumMg,
    riboflavinMg: total.riboflavinMg + profile.riboflavinMg,
    niacinMg: total.niacinMg + profile.niacinMg,
    containsArtificialDyes: total.containsArtificialDyes || profile.containsArtificialDyes,
    containsArtificialPreservatives: total.containsArtificialPreservatives || profile.containsArtificialPreservatives,
    containsAlcohol: total.containsAlcohol || profile.containsAlcohol,
  }), EMPTY_NUTRIENT_PROFILE);
}

/**
 * Scales every numeric field by `factor` (portion scaling on manual/recipe
 * log entries, or dividing a week's sum by 7 for the "7-day rolling
 * average vs. daily limit" weekly-evaluation semantics — see
 * data/foodLog.ts). Boolean flags are unaffected by scale.
 */
export function scaleNutrientProfile(profile: NutrientProfile, factor: number): NutrientProfile {
  return {
    calories: profile.calories * factor,
    sodiumMg: profile.sodiumMg * factor,
    potassiumMg: profile.potassiumMg * factor,
    phosphorusMg: profile.phosphorusMg * factor,
    saturatedFatG: profile.saturatedFatG * factor,
    transFatG: profile.transFatG * factor,
    addedSugarG: profile.addedSugarG * factor,
    fiberG: profile.fiberG * factor,
    proteinG: profile.proteinG * factor,
    omega3G: profile.omega3G * factor,
    carbsG: profile.carbsG * factor,
    fatG: profile.fatG * factor,
    ironMg: profile.ironMg * factor,
    vitaminDMcg: profile.vitaminDMcg * factor,
    calciumMg: profile.calciumMg * factor,
    zincMg: profile.zincMg * factor,
    biotinMcg: profile.biotinMcg * factor,
    vitaminAMcg: profile.vitaminAMcg * factor,
    vitaminCMg: profile.vitaminCMg * factor,
    vitaminKMcg: profile.vitaminKMcg * factor,
    vitaminB12Mcg: profile.vitaminB12Mcg * factor,
    vitaminB6Mg: profile.vitaminB6Mg * factor,
    folateMcg: profile.folateMcg * factor,
    magnesiumMg: profile.magnesiumMg * factor,
    riboflavinMg: profile.riboflavinMg * factor,
    niacinMg: profile.niacinMg * factor,
    containsArtificialDyes: profile.containsArtificialDyes,
    containsArtificialPreservatives: profile.containsArtificialPreservatives,
    containsAlcohol: profile.containsAlcohol,
  };
}

const KCAL_PER_G_PROTEIN = 4;
const KCAL_PER_G_CARB = 4;
const KCAL_PER_G_FAT = 9;

/**
 * Protein/carbs/fat as shares of calories, for the Tracker's macro
 * breakdown chart. Percentages are of the three macros' own combined
 * calorie contribution (proteinCal + carbsCal + fatCal), not of
 * `profile.calories` directly — the two can differ slightly (alcohol
 * calories, rounding in seed data) and dividing by the macro-calorie total
 * keeps the three percentages summing to 100%, which is what a donut/
 * stacked-bar chart needs to render correctly. Fiber is reported as a
 * plain gram figure alongside, not folded into the percentage split — its
 * calories are already counted inside carbsG, so treating it as a fourth
 * calorie-share would double-count.
 */
export function computeMacroBreakdown(profile: NutrientProfile): MacroBreakdown {
  const proteinCal = profile.proteinG * KCAL_PER_G_PROTEIN;
  const carbsCal = profile.carbsG * KCAL_PER_G_CARB;
  const fatCal = profile.fatG * KCAL_PER_G_FAT;
  const macroCalTotal = proteinCal + carbsCal + fatCal;

  const pct = (cal: number) => (macroCalTotal > 0 ? cal / macroCalTotal : 0);

  return {
    totalCalories: profile.calories,
    proteinG: profile.proteinG,
    carbsG: profile.carbsG,
    fatG: profile.fatG,
    fiberG: profile.fiberG,
    proteinPct: pct(proteinCal),
    carbsPct: pct(carbsCal),
    fatPct: pct(fatCal),
  };
}
