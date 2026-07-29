# app — React Native client

Expo (managed, TypeScript) client for the Condition-Aware Nutrition Companion.
Phase 1: navigation shell + WatermelonDB local schema. Phase 3: the
deterministic nutrient-threshold engine and a mock nutrient data provider.
Phase 4: a seed recipe corpus, recipe browse/search/detail UI, and the
Recipe Detail screen wired into the Phase 3 evaluator. Phase 2 (built out
of sequence after 3/4 — see below): the onboarding wizard (conditions +
symptoms), the symptom library content, and post-onboarding edit screens
in Settings. Notification preferences (weekly-reminder day/time + meal
check-in on/off + granularity) and food preferences (dietary pattern,
allergies/intolerances, disliked ingredients, cooking time/equipment)
were both added as further onboarding steps at the owner's explicit
request after Phase 2 originally landed — both go beyond Phase 2's
original acceptance-criteria list in the implementation plan; see that
file's Phase 2 section for the addenda. The onboarding wizard now covers
all 6 steps of the design guide's §1.1 flow. **Phase 5 (this update):**
the Food Tracker — manual and recipe-based (portion-scaled) logging to
`food_log`, daily/rolling-week totals evaluated against every active
condition via the unmodified Phase 3 evaluator, and — at the owner's
explicit request — the design guide's full Running Summary panel (macro
breakdown chart, vitamins/minerals grid against a new general-DRI
reference, consistency stat, and a placeholder plain-language recap).

**Why Phase 2 landed after 3/4:** the owner asked to jump ahead to Phase
3/4 first since neither depended on the onboarding UI, only on the
condition-rules content and the (at the time, empty) `user_conditions`
table — Recipe Detail's fit display showed an explicit empty state until
this phase existed. That empty state is now live: once a user has
selected at least one condition, Recipe Detail's fit/caution/conflict
output appears with no code changes on that end.

## What's here

- **Navigation** (`src/navigation/`) — follows the design guide's §1.5 5-tab
  bottom-bar IA, confirmed by the owner:
  - `RootNavigator.tsx` (native-stack): `Onboarding` (`OnboardingStack`) ->
    `Main` -> `RecipeDetail`. `RecipeDetail` is root-level (not inside a
    tab) so it overlays the tab bar when pushed from Planner or Cookbook.
    **As of Phase 2**, this also does a one-time async check
    (`hasCompletedOnboarding`) before mounting the navigator at all, to
    decide the initial route — see "Onboarding notes" below.
  - `MainTabs.tsx` (bottom-tabs, `Main`'s component): Planner (default tab),
    Tracker, Cookbook (`CookbookStack`), Progress, Settings.
  - `SettingsStack.tsx` (native-stack, nested inside the Settings tab):
    SettingsHome -> Conditions / Symptoms / FoodPreferences /
    NotificationPreferences. These mount the same
    `ConditionPicker`/`SymptomChecklist`/`FoodPreferencesForm`/
    `NotificationPreferencesForm` components `OnboardingStack` uses — per
    the design guide, "don't build a second edit UI, reuse the wizard
    steps as standalone editable screens."
  - `OnboardingStack.tsx` (native-stack, nested inside the Onboarding
    route, **added Phase 2**): Welcome -> Conditions -> Symptoms ->
    FoodPreferences -> NotificationPreferences -> Summary, matching all 6
    steps of the design guide's §1.1 flow. See "Onboarding notes" below.
  - `CookbookStack.tsx` (native-stack, nested inside the Cookbook tab,
    **added Phase 4**): CookbookHome -> RecipeList. See "Recipe UI notes"
    below for why browse/search is nested here rather than living directly
    in the Cookbook tab screen.
  - `types.ts` is the single source of truth for all five navigators'
    param lists and composite screen-prop types (`RootStackScreenProps`,
    `MainTabScreenProps`, `SettingsStackScreenProps`,
    `CookbookStackScreenProps`, `OnboardingStackScreenProps`), following
    React Navigation's documented nested-navigator TypeScript pattern.
- **WatermelonDB schema** (`src/data/schema.ts`, now **v3**) — the 7 tables
  from the architectural decisions (`conditions`, `symptoms`,
  `user_conditions`, `user_symptoms`, `food_log`, `recipes_cache`,
  `nutrient_cache`) plus `notification_preferences` (v1 -> v2) and
  `food_preferences` (v2 -> v3, **added this update**) — both real
  migrations in `src/data/migrations.ts`, not just version bumps with
  nothing to migrate. See "Schema notes" below — column-level shape isn't
  specified anywhere in `/plans` (no PRD file exists in this repo, only
  the architecture doc, design guide, and implementation plan), so this
  is engineering judgment, not a transcription of a spec.
- **Deterministic nutrient engine** (`src/engine/evaluator.ts`) — the
  "LLM explains, never calculates" core from the PRD. Takes any
  `NutrientProfile` (a single food/recipe, or a caller-aggregated
  daily/weekly total — the evaluator doesn't know or care which) plus a
  list of active `ConditionId`s, and returns a fit/caution/conflict status
  **per condition, independently** — never collapsed to one answer, per
  PRD Story 2. See "Engine notes" below for the rule types and how status
  is computed.
- **Condition-rules content** (`src/content/condition-rules.json`,
  typed via `src/content/index.ts`) — the bundled versioned JSON for all 7
  MVP conditions from the PRD's condition library table, each rule tagged
  with an evidence-strength label and a source citation. See "Engine
  notes" below — this is real clinical-adjacent content sourced from
  public guidelines, not yet RD-reviewed.
- **`NutrientDataProvider`** (`src/providers/NutrientDataProvider.ts`) —
  interface for nutrient ground-truth lookup, with a mock implementation
  (`src/providers/mock/MockNutrientDataProvider.ts`) covering 12
  representative foods with realistic canned nutrient data. Phase 6 adds a
  real USDA FoodData Central-backed implementation
  (`src/providers/real/`) behind the same interface — no call-site
  changes required when that swap happens.
- **`RecipeProvider`** (`src/providers/RecipeProvider.ts`, **added Phase
  4**) — interface for recipe content lookup, with a seed implementation
  (`src/providers/mock/SeedRecipeProvider.ts`) covering 15 hand-entered
  recipes, full per-serving `NutrientProfile` included on every recipe (it
  reuses the engine's type directly, so a recipe is evaluable with no
  mapping step). Stands in for a real MyPlate Kitchen/Nutrition.gov
  ingestion pipeline until USDA/NAL bulk-access terms are confirmed (PRD
  §4's flagged risk) — deliberately not a scraper.
- **Recipe browse/search/detail UI** (`src/domains/recipes/screens/`,
  **added Phase 4**) — `RecipeListScreen.tsx` (search-as-you-type over the
  seed corpus) and a rewritten `RecipeDetailScreen.tsx` that loads a
  recipe via `SeedRecipeProvider`, loads the user's active conditions from
  the real `user_conditions` WatermelonDB table, and renders the Phase 3
  evaluator's fit/caution/conflict output per condition, with the specific
  numeric fact behind each status. See "Recipe UI notes" below.
- **`getActiveConditionIds`** (`src/data/activeConditions.ts`, added
  Phase 4) — takes a `Database` instance and returns every active
  `ConditionId` from `user_conditions` (every row in that table IS an
  active selection, per Phase 2's cap-of-5 model — no separate "active"
  flag). Deliberately takes `Database` as a parameter rather than
  importing the app-wide singleton internally — see "Recipe UI notes".
- **Symptom library content** (`src/content/symptom-library.json`, typed
  via `src/content/symptomTypes.ts`, **added Phase 2**) — transcribed
  directly from the PRD's MVP Symptom Library table (29 entries: 27
  regular + 2 red-flag — see "Onboarding notes" below on the "28-symptom"
  count used informally elsewhere), each tagged with body system,
  associated nutrients, evidence strength, and an `isRedFlag` marker for
  Phase 9's routing logic.
- **`ConditionPicker` / `SymptomChecklist` / `FoodPreferencesForm` /
  `NotificationPreferencesForm`** (`src/domains/onboarding/components/`,
  **added Phase 2**, `FoodPreferencesForm` added in this update) — the
  actual onboarding wizard UI, shared between `OnboardingStack` and
  `SettingsStack` (see "Navigation" above). All four read/write real
  WatermelonDB data via the helpers below and take an `onComplete`
  callback injected by whichever navigator mounts them, so there's
  exactly one implementation of each, not two.
- **Food preference option lists** (`src/content/foodPreferenceOptions.ts`,
  **added this update**) — plain TS consts, not JSON (unlike
  condition-rules/symptom-library — this isn't clinical content needing
  an RD-review/versioning story, just static reference lists): 7 dietary
  patterns, the FDA/FASTER Act "Big 9" major allergens plus 2 common
  intolerances, 4 cooking-time bands, and 7 equipment categories. See
  "Food preferences notes" below for where each list came from — none of
  it is in the PRD or design guide beyond dietary pattern's 4 named
  examples.
- **`getUserConditionSelections` / `saveUserConditionSelections`**
  (`src/data/userConditions.ts`), **`getUserSymptomEntries` /
  `saveUserSymptomEntries`** (`src/data/userSymptoms.ts`),
  **`getFoodPreferences` / `saveFoodPreferences`**
  (`src/data/foodPreferences.ts`, **added this update**), and
  **`getNotificationPreferences` / `saveNotificationPreferences`**
  (`src/data/notificationPreferences.ts`) — read/write helpers, all
  following the same "take a `Database` parameter, don't import the
  singleton" pattern as `getActiveConditionIds`. The conditions/symptoms
  saves are wipe-and-rewrite (replace the whole table); food/notification
  preferences are single-row upserts instead (update-in-place if a row
  exists, create otherwise) — see "Onboarding notes" for why each is
  correct for its table's shape.
- **`hasCompletedOnboarding`** (`src/data/onboardingStatus.ts`, **added
  Phase 2**) — thin wrapper over `getActiveConditionIds`: onboarding is
  considered complete once at least one condition is selected. Drives
  `RootNavigator`'s initial-route check.
- **`data/foodLog.ts`** (**added Phase 5**) — `logManualFoodEntry`/
  `logRecipeEntry` (both portion-scale the profile before freezing it into
  `nutrient_snapshot_json`), `getFoodLogEntriesInRange`,
  `deleteFoodLogEntry`, and the pure `getTodayRange`/`getRollingWeekRange`
  date-window helpers (kept in this file, not a separate module, so they
  fall under the `data` Jest project's `testMatch` — see "Testing" below).
  Same "take a `Database` parameter" pattern as every other data module.
- **`engine/aggregate.ts`** (**added Phase 5**) — `sumNutrientProfiles`/
  `scaleNutrientProfile` (turn a list of `food_log` entries into one
  aggregated `NutrientProfile`, or scale a week's sum down to a rolling
  daily average) and `computeMacroBreakdown` (protein/carbs/fat as calorie
  shares, fiber as a plain gram figure). The Phase 3 evaluator itself
  needed zero changes to evaluate an aggregated total — it was always
  just "some `NutrientProfile`" to it.
- **`engine/micronutrients.ts`** (**added Phase 5**) — builds the
  Tracker's vitamins/minerals grid (Iron, Vitamin D, Potassium, Calcium —
  the four the design guide's own mockup shows) per its "two reference
  systems" instruction: a nutrient with an active condition's own
  ceiling/floor rule reuses that rule's real evaluator output directly;
  everything else falls back to `content/nutrient-reference-values.json`'s
  general DRI reference.
- **`engine/recap.ts`** (**added Phase 5**) — `buildTrackerRecap`, a
  deterministic, template-only stand-in for Phase 7's real
  `ExplanationProvider`. Every sentence is built from facts the evaluator
  already computed; it is explicitly **not** an LLM call (this phase has
  zero AWS dependency, same as Phases 1-4).
- **`engine/statusPresentation.ts`** (**added Phase 5**) — `STATUS_LABEL`/
  `STATUS_COLOR`, extracted from `RecipeDetailScreen` once the Tracker
  needed the identical fit-status color mapping, so a status can't render
  in two different colors on two different screens.
- **`content/nutrient-reference-values.json`** (**added Phase 5**,
  typed via `content/index.ts`'s `nutrientReferenceValues`) — general adult
  DRI values (NIH ODS) for the 4 micronutrient-grid nutrients, used only
  when no active condition's own rule covers that nutrient. Same
  unpersonalized-representative-default caveat as condition-rules.json's
  obesity calorie ceiling / ADHD protein floor — see its own
  `_disclaimer` field.
- **Tracker UI** (`src/domains/tracker/`, **added Phase 5**) —
  `TrackerScreen.tsx` (Day/Week toggle, the summary panel, today's logged
  entries with delete) and `AddLogEntryScreen.tsx` (Food/Recipe toggle,
  meal-slot chips, search, portion scale), plus three presentation
  components (`TrackerSummaryPanel`, `MacroBreakdownBar`, `NutrientGauge`)
  under `src/domains/tracker/components/`. `AddLogEntry` is a root-level
  `RootStackParamList` screen, same overlay-the-tab-bar pattern as
  `RecipeDetail` (see `navigation/types.ts`).

## Schema notes

- `conditions` / `symptoms` are local catalog mirrors of the bundled
  condition-rules / symptom-library JSON (`src/content`). `user_conditions`
  / `user_symptoms` are the user's actual selections — kept as separate
  tables so the catalog can be re-synced from a content update without
  touching user data. **Note:** as of Phase 2, nothing actually writes to
  the `conditions`/`symptoms` catalog-mirror tables yet — the onboarding
  UI reads condition/symptom metadata directly from `src/content` (the
  JSON is already local and bundled, so there's no sync step to perform
  yet); the mirror tables exist for a future content-update/sync flow,
  not because today's UI needs them populated.
- `user_conditions.priority` exists to support the "cap of 5, deprioritize
  one" flow from Phase 2's acceptance criteria.
- `food_log.nutrient_snapshot_json` freezes the nutrient profile at log
  time, deliberately, so a later USDA data refresh can't retroactively
  change a day's historical totals.
- `recipes_cache` / `nutrient_cache` — **removed in schema v6 (2026-07-22)**.
  Both were speculative Phase 4/6 scaffolding for caching provider results
  as a `data_json` blob, but neither `RecipeProvider` (recipes ship as a
  bundled generated file — see "MyPlate ingestion notes") nor
  `NutrientDataProvider` (its real implementation calls the backend live,
  no client-side cache — see backend/README.md "USDA snapshot ingestion")
  ended up needing a client-side cache table at all. Confirmed zero reads/
  writes anywhere before dropping them (`src/data/migrations.ts`'s v6
  migration, `unsafeExecuteSql('DROP TABLE IF EXISTS ...')`).
- `notification_preferences` is a **singleton table** — at most one row,
  ever. No `isActive`/`userId` discriminator column, because there's
  exactly one user per on-device database (no accounts, per the
  architecture doc). Deliberately has no default row: the weekly
  reminder's day/time fields simply don't exist until the user picks
  them, per the design guide's explicit "no hardcoded default" instruction
  — `getNotificationPreferences` returns `null` until that first save.
- `food_preferences` (**added this update**) is also a **singleton
  table**, same reasoning as `notification_preferences`, but with no
  "no default" requirement on any field — the whole row can stay absent
  indefinitely if the user skips the step. Array-valued fields
  (`allergies_json`, `disliked_ingredients_json`, `equipment_json`) use
  WatermelonDB's `@json` field decorator (`sanitizer: (raw) => Array.isArray(raw) ? raw : []`)
  rather than hand-rolled `JSON.stringify`/`JSON.parse` in the data layer
  — it stores/parses automatically and the model field is just a plain
  `string[]`.
- Schema is now **version 3** (`src/data/migrations.ts` has two real
  migrations: v1 -> v2 adds `notification_preferences`, v2 -> v3 adds
  `food_preferences`, both via `createTable`). Add a new migration entry
  — not a schema.ts edit in place — for any future released table-shape
  change.
- **Phase 5 needed no schema migration at all** — `food_log`'s columns
  (`meal_slot`, `source`, `recipe_id`, `food_description`,
  `portion_scale`, `nutrient_snapshot_json`) were already provisioned in
  Phase 1's v1 schema, forward-looking for exactly this phase. `NutrientProfile`
  itself did grow 5 new fields (`carbsG`, `fatG`, `ironMg`, `vitaminDMcg`,
  `calciumMg`, for the macro chart and micronutrient grid) — but that's a
  TypeScript interface, not a DB column, and the frozen
  `nutrient_snapshot_json` blob absorbs new fields with no migration
  needed either.

## Engine notes

- **No PRD file existed in `/plans` when Phase 1 was built** — it was
  located at `/Users/kennethshipman/Claude/Diet App/diet-app-prd.md` and
  has now been copied into `plans/diet-app-prd.md` per the owner's
  instruction, so it's real repo context going forward. It supplies the
  actual 7-condition MVP library (names, categories, rule types) and the
  28-symptom library (the latter isn't consumed until Phase 9) — Phase 3's
  condition-rules content is a direct transcription of that table, not
  invented.
- **Numeric thresholds are sourced from public clinical guidelines (AHA,
  FDA, NKF/KDOQI, NIH ODS), cited per rule in `condition-rules.json`** —
  an explicit owner decision (2026-07-19), since no PRD-supplied numeric
  values or contracted-RD input exist yet. Per the PRD's own evaluation
  strategy, this table must be reviewed by a contracted RD at launch and
  at each new condition addition — **treat every threshold as provisional
  until that review happens.** The JSON's `_disclaimer` field carries this
  same note so it travels with the content itself, not just this README.
- **Ceiling rules can reach "conflict"; floor rules never do.** A single
  food exceeding a daily sodium ceiling is a real safety-relevant fact
  (PRD Story 2's own worked example). A single food that's merely low in
  fiber/protein/omega-3 isn't unsafe the way a ceiling breach is — nearly
  every individual food would "fail" a floor if floors were checked with
  the same severity, which would make the status noisy and not
  trustworthy. Floor rules top out at `"caution"`.
- **"Pattern" rules the PRD names but that aren't evaluable from a single
  `NutrientProfile`** — diabetes's carb-consistency-per-meal, ADHD's
  meal-timing consistency, obesity's portion-pattern guidance — are
  encoded as `requires_data` rules. The evaluator surfaces them as
  `"not_evaluated"` with an explicit reason rather than silently omitting
  them or guessing a number. They're deferred to Phase 5/9, where the
  tracker layer has the actual multi-meal sequence needed to evaluate a
  pattern.
- **CKD's staged protein guidance is also `requires_data`, deliberately not
  approximated.** KDOQI's protein target is scaled to the user's body
  weight (~0.55-0.60 g/kg/day), and the app doesn't capture body weight
  anywhere yet. Guessing a default body weight for a *protein-restriction*
  rule in kidney disease is a real safety risk, not just an accuracy
  nicety — silently over- or under-restricting protein — so this one is
  deferred rather than given a representative default, unlike a couple of
  lower-stakes rules below.
- **Two rules do use an unpersonalized representative default, flagged via
  each rule's `note` field:** obesity/weight-management's calorie ceiling
  (a generic 2,000kcal FDA reference, since no height/weight/activity data
  exists to compute a real TDEE) and ADHD's protein floor (a generic 75kg
  reference body weight). These were judged lower-stakes than CKD's
  protein ceiling — being mildly off on a floor (encouraging a bit more
  protein than strictly needed) or a general calorie budget isn't an
  active restriction that could be dangerously wrong in the other
  direction, unlike CKD's protein ceiling.
- **Evidence-strength tiering follows the PRD's own instruction (§3):**
  cardiometabolic/renal rules are tagged `"strong"`; ADHD's rules are
  tagged `"moderate"` or `"weak"` (the artificial-dye flag specifically is
  `"weak"`, since dye-avoidance is the least-settled part of the ADHD
  evidence base per the PRD's own framing). This tag is meant to let a
  later LLM explanation hedge language accordingly — it doesn't change
  the fit/caution/conflict computation itself.

## Ingredient quantity formatting notes

**Fixed 2026-07-29 — "0.3333333333333333 Cup Raisins" in the Shopping List (owner-caught).** `ShoppingListItem.quantity`/`Ingredient.quantity` are `number`s, and both `ShoppingListScreen.tsx` and `RecipeDetailScreen.tsx`'s Ingredients list interpolated them straight into display text with no formatting — so an ingested "1/3 cup" (stored as `0.3333333333333333`, and several MyPlate-ingested recipes carry this exact value) rendered verbatim. The owner correctly guessed this was the same class of bug as an earlier fix ("probably needs the format fix for decimals as well") — this codebase already has the identical `formatValue` helper (round to 1 decimal, no trailing zero on a whole number) duplicated privately in `evaluator.ts`/`explanationFacts.ts`/`symptomCorrelation.ts` for nutrient values; this is that same convention applied to ingredient quantities.

**New `formatIngredientQuantity` in `engine/shoppingList.ts`**, used at both render sites. Deliberately a formatting-only fix, not a data fix or a type change: `ShoppingListItem.quantity`/`Ingredient.quantity` stay full-precision numbers — `buildShoppingList`'s own summation (`existing.quantity += ingredient.quantity`) needs the real value, and rounding before summing would compound error across multiple planned slots of the same ingredient. Only the formatted copy, computed at the point of display, is rounded.

**Recipe Detail had the identical bug**, found while fixing the reported one — same raw `ingredient.quantity` interpolation in its own Ingredients list, same fix applied there too, since it reads from the exact same `Ingredient.quantity` field.

Covered by `shoppingList.test.ts` (`formatIngredientQuantity`'s own rounding/whole-number cases, plus a case confirming the raw summed `quantity` is never itself rounded) and one regression test each in `ShoppingListScreen.test.tsx`/`RecipeDetailScreen.test.tsx` using the real "ambrosia" seed recipe's own `0.3333333333333333`-cup "flaked coconut" ingredient — real ingested data, not a synthetic fixture — asserting the rendered text reads "0.3 cup flaked coconut" and never contains the raw repeating decimal.

## Recipe UI notes

- **Two navigation/architecture decisions were made with the owner before
  building this phase** (both asked via clarifying questions, not
  assumed): where recipe browse/search should live, given the design
  guide frames the Cookbook tab specifically as "saved/favorited recipes"
  (favoriting isn't built yet) and describes full corpus search as
  reached via the Planner's suggestion sheet — which isn't itself one of
  the 10 numbered implementation phases; and how Recipe Detail should
  source "active conditions" for fit evaluation, given Phase 2 (which
  would populate `user_conditions`) was skipped.
- **Recipe browse/search is nested under Cookbook** (`CookbookStack`:
  CookbookHome -> RecipeList), rather than being CookbookScreen itself.
  Owner's choice, specifically so adding real favoriting later (Cookbook
  = saved-only, per the design guide) won't require restructuring
  navigation — the "browse everything" and "saved" concepts already live
  on separate screens even though, for now, CookbookHome doesn't do
  anything but link to RecipeList.
- **Recipe Detail reads active conditions from the real `user_conditions`
  table**, not a hardcoded demo set — owner's choice, favoring
  forward-compatible/real wiring over throwaway scaffolding. Since Phase
  2 hasn't been built, that table is empty right now, so the screen shows
  an explicit empty state ("Add your conditions in Settings to see fit
  status for this recipe") rather than a blank or misleading fit section.
  Once Phase 2 lands and actually writes to `user_conditions`, fit status
  will appear with no changes needed to Recipe Detail itself.
- **Testing `RecipeDetailScreen` under jest-expo without touching real
  WatermelonDB:** `src/data/activeConditions.ts`'s `getActiveConditionIds`
  takes a `Database` instance as an explicit parameter rather than
  importing the app-wide singleton (`src/data/index.ts`) internally. That
  keeps the function pure and trivially unit-testable against a fresh
  in-memory `createDatabase()` (`src/data/__tests__/activeConditions.test.ts`,
  in the `data` Jest project). `RecipeDetailScreen.tsx` still needs the
  real singleton for production use, so its own test
  (`RecipeDetailScreen.test.tsx`, in the `app`/jest-expo project) mocks
  both `../../../data` (the singleton) and `../../../data/activeConditions`
  wholesale — this prevents the real `createDatabase('dietapp')` call
  (and the native-module crash that follows under jest-expo's RN Haste
  resolution, same issue documented under "Testing" below) from ever
  running during that test.
- **The seed recipe corpus (`src/providers/mock/recipes.ts`) includes a
  couple of deliberately extreme recipes** to exercise PRD Story 2's own
  worked example end-to-end: `homestyle-miso-ramen-bowl` is high enough
  in sodium to conflict both hypertension and CKD while still fitting
  diabetes (low added sugar) — mirroring the PRD's "a diabetes-friendly
  recipe exceeds a CKD sodium ceiling" example exactly — and
  `cinnamon-roll-french-toast-bake` is the reverse pairing (conflicts
  diabetes, fits CKD). Both are covered by tests proving the two
  conditions' results are shown independently, never collapsed to one
  answer.

## Tracker notes

- **Three decisions were made with the owner before building this phase**
  (all asked via clarifying questions, not assumed): whether to scope the
  Tracker's Running Summary to the implementation plan's own smaller
  Phase 5 AC list or build the design guide's full mockup now; how to
  define the "weekly" window, since neither the PRD nor the plan says;
  and whether manual entry should be restricted to the mock
  `NutrientDataProvider`'s 12-food catalog or also allow free-text entry
  with no nutrient data behind it.
- **Owner chose the full mockup build.** This meant adding 5 fields to
  `NutrientProfile` (`carbsG`, `fatG`, `ironMg`, `vitaminDMcg`,
  `calciumMg`) purely for the macro chart and micronutrient grid — none of
  the 7 MVP conditions' rules reference them, so `condition-rules.json`
  needed no changes. Every existing `MOCK_FOODS` (12) and `SEED_RECIPES`
  (15) entry got realistic estimated values for these 5 fields (same
  "engineering-estimated, not fabricated round numbers" standard as the
  rest of that seed content — see "Engine notes"). The streak/badge
  tie-in the mockup also shows was out of scope at the time — it depends
  on the Progress tab's gamification system, which wasn't part of any
  numbered phase yet. It now is: see `plans/diet-app-implementation-plan.md`
  "Phase 14," which also closes this Tracker tie-in gap.
- **Weekly window is a rolling 7 days ending today** (today + the 6 days
  before it), not a Mon-Sun calendar week — `getRollingWeekRange` in
  `data/foodLog.ts`. The Tracker's "Week" toggle evaluates the **7-day
  rolling average day** (the week's summed total scaled by 1/7) against
  the same per-day ceiling/floor thresholds the evaluator already uses for
  a single day, rather than scaling the thresholds up — the two are
  mathematically identical for ceiling rules, but "average day vs. daily
  limit" reads more naturally in the facts shown to the user. The
  always-on "N/7 days tracked" consistency stat is computed over this same
  rolling window regardless of which toggle (Day/Week) is selected,
  matching the design guide's own mockup.
- **Manual entry is restricted to whatever `NutrientDataProvider` search
  actually returns**, not free-text (at the time this decision was made,
  that meant the mock's 12-food catalog; since 2026-07-22 it's real USDA
  Branded Foods search via `RealNutrientDataProvider` — see "Phase 6
  notes"). A free-text entry would still need *some* `NutrientProfile` to
  satisfy `food_log`'s schema — almost certainly all-zero — which would
  silently understate that day's/week's totals against a real ceiling
  rule (e.g. logging an unlisted high-sodium food as "0mg sodium" could
  hide a genuine CKD conflict). This follows the same "no silent guessing
  on safety-relevant numbers" precedent as Phase 3's `requires_data` rules
  (see "Engine notes").
  `AddLogEntryScreen`'s Food/Recipe segmented control is the only
  logging entry point built this phase — the design guide's other two
  (§1.3: one-tap "I ate this" from a planned meal, and from a meal-check-
  in push notification) both depend on Planner/notification features this
  plan hasn't reached yet, so there was nothing to wire them into.
- **Macro breakdown is a stacked bar, not a donut**, despite the design
  guide's own mockup using a CSS conic-gradient circle. React Native's
  `View` has no conic-gradient primitive — that's CSS/web-only — and
  adding a charting library (`react-native-svg` or similar) would be a new
  native dependency this phase doesn't otherwise need, which matters more
  than usual right now given this repo's native build is already
  unverified on this machine (see "Known local-environment gaps"). The
  stacked bar shows the identical information (protein/carbs/fat as
  calorie-share percentages, fiber as a plain gram figure alongside —
  fiber's calories are already counted inside `carbsG`, so folding it into
  a fourth percentage segment would double-count).
- **The micronutrient grid is fixed to exactly 4 nutrients** (Iron,
  Vitamin D, Potassium, Calcium) — the ones the design guide's own mockup
  actually shows — rather than an open-ended "core micronutrients" set,
  since `NutrientProfile` doesn't carry a broader vitamin/mineral panel and
  inventing one wasn't asked for.
- **The "two reference systems" logic reuses the real evaluator, never
  duplicates its math**: `engine/micronutrients.ts` calls the same
  `evaluateNutrientProfile` the condition-fit rollup uses, then for each of
  the 4 grid nutrients looks for a matching active-condition rule's
  already-computed `RuleEvaluation` (e.g. CKD's potassium ceiling) before
  falling back to the general DRI reference. This is why the CKD-active
  potassium row and the plain condition-fit rollup can never disagree —
  they're reading the same computed fact, not two independent
  calculations.
- **The placeholder recap (`engine/recap.ts`) is deliberately not an LLM
  call.** Phase 7 is where a real `ExplanationProvider`/Bedrock-backed
  version lands; this phase has zero AWS dependency, same as Phases 1-4.
  Every sentence is built from facts the evaluator/micronutrient grid
  already computed, so swapping in the real provider later is a drop-in
  replacement at the call site — same pattern as `NutrientDataProvider`/
  `RecipeProvider`.
- **No date navigation — Day view is always today, "Add entry" always
  logs to now.** Neither the PRD nor the implementation plan's Phase 5 AC
  asks for browsing/back-dating past days, so a calendar/date-picker UI
  wasn't built. `TrackerScreen`'s entry list ("Today's meals") is shown
  regardless of the Day/Week toggle, matching the design guide's own
  mockup layout, which shows that list under a toggleable summary panel
  rather than the list itself changing shape per toggle.
- **A recipe-sourced `food_log` entry's `food_description` stores the
  recipe's name**, not just its `recipe_id` — an engineering-judgment call
  so the entry list can render without a second `RecipeProvider.getRecipe`
  lookup per row. Both are frozen at log time, consistent with
  `nutrient_snapshot_json`'s own "a later corpus change shouldn't rewrite
  history" reasoning (see "Schema notes").
- **Encountered and fixed this phase, unrelated to the code itself:** the
  `data` Jest project's WatermelonDB tests were all failing at the start
  of this phase with a `better-sqlite3` "incompatible architecture (have
  'x86_64', need 'arm64')" error — a stale prebuilt native binary, not a
  code regression (confirmed: every failing test predated this phase's
  changes). Fixed with `npm rebuild better-sqlite3` inside `app/`. If this
  recurs on a future machine/Node version, that's the fix — it's a
  Node-native-module rebuild, unrelated to the app's own source.
- **"Revise your plan" link (Phase 12 follow-up, 2026-07-24):** when the
  Tracker's deterministic evaluation flags either an active condition rule
  (caution/conflict) or a general-DRI micronutrient as not meeting target,
  `TrackerSummaryPanel` shows a "Revise your plan →" link under the recap
  that navigates straight to `MealSuggestionChat` with the offending
  nutrient's short label (e.g. "Sodium", "Iron") pre-filled and auto-asked
  — `engine/recap.ts`'s new `findNotableNutritionConcern`, reusing
  `buildTrackerRecap`'s exact worst-condition-rule-first/else-lowest-
  micronutrient precedence over the same deterministic facts, so the link
  and the recap text never disagree about what's flagged. Owner-confirmed
  decisions (asked, not assumed): the link lands directly on the
  suggestion chat rather than the bare Planner tab, since that's the only
  search-capable screen not tied to a specific planner slot; the trigger
  fires on either an over-limit condition or an under-target micronutrient
  (not just one direction); and the query is just the short label, not an
  invented fuller phrase. Gated on the current period actually having
  logged entries (`todayEntries`/`weekEntries` non-empty) — an entirely
  empty profile trivially reads as "caution" on every micronutrient (0% of
  any target), which would otherwise show the link on a day nothing's been
  logged at all, not because a goal was actually missed.
- **Fixed 2026-07-28 — "worst rule" picked the wrong nutrient (owner-reported
  bug):** the recap headline, the condition pills' fact line (both Tracker
  and Planner's day forecast), and the "Revise your plan" link's query were
  all independently computing "the rule that's making this condition
  flagged" the same buggy way: `ruleEvaluations.filter(status !==
  'not_evaluated').sort(percentOfLimit desc)[0]`. That filter lets a
  perfectly-fine `'fits'`-status rule win, and the sort treats every rule as
  if higher `percentOfLimit` always means worse — true for ceiling rules
  (closer to/over a limit) but backwards for floor rules (worse the
  *lower* it is, further from the target). Concretely: hyperlipidemia's
  saturated fat sat at 79% of its limit but still "fits" (its caution
  threshold is 80%), while fiber sat at 5% of its target and was the actual
  `'caution'`. The old code picked saturated fat every time — exactly what
  the owner saw ("stayed well within limits for saturated fat, but says low
  on fiber... Revise plan auto-populating for saturated fat"). Fixed with a
  single new exported `findWorstRuleEvaluation` in `engine/evaluator.ts`
  that (1) filters to only `'conflict'`/`'caution'` rules — a `'fits'` or
  `'not_evaluated'` rule can never be *the reason* a condition is flagged —
  then (2) ranks conflict above caution, and (3) within the same status
  breaks ties with a direction-aware badness score (ceiling: higher
  `percentOfLimit` is worse; floor: lower is worse). `engine/recap.ts`
  (`buildTrackerRecap` and `findNotableNutritionConcern`),
  `TrackerSummaryPanel`, and `PlannerDayForecast` all now call this one
  function instead of each duplicating the old inline sort.
- **"Add to plan" closes the gap the revise-plan link left open (2026-07-24
  follow-up):** the suggestion chat previously had no way to actually place
  a recipe into the plan — only view detail or favorite. `AddToPlanScreen`
  (new, `domains/recipes/screens/`) lists every day in the visible rolling
  week for that recipe's own meal type (a recipe belongs to exactly one),
  empty days sorted first; already-filled days are still offered (tapping
  overwrites, the same re-plan convention the Planner grid itself already
  uses) with the currently-planned recipe's name shown so the user knows
  what they'd replace. Reachable from every suggestion card in
  `MealSuggestionChatScreen`, regardless of entry point (Tracker's link or
  Cookbook's own "Ask for a suggestion") — one consistent affordance, not a
  flow-specific one-off. After assigning, the flow returns to the
  suggestion results (owner's choice), not all the way out.
- **Fixed 2026-07-28 — confirmation toast after "Add to plan" (owner-reported
  gap):** tapping a slot in `AddToPlanScreen` used to call `setPlannedMeal`
  and immediately `navigation.goBack()` with zero visible feedback — the
  owner had to separately navigate to the Planner tab to confirm the add
  actually took. Fixed by replacing the slot list with a brief confirmation
  view ("Added to your plan" + recipe name, day, and meal slot, e.g. "Turkey
  Chili · Sun 26 · Dinner") on a successful add, auto-navigating back after
  `CONFIRMATION_HOLD_MS`. Self-contained to this one screen (no
  cross-screen/global toast state) since the confirmation only needs to be
  visible for the moment right after the tap, before this screen pops
  itself.
  **Lengthened same day** — the initial 1100ms hold wasn't enough to
  actually read ("I couldn't read it fast enough"): raised to 5000ms and
  added an explicit "Done" button on the confirmation (in addition to
  auto-dismiss) rather than relying on the owner to discover that tapping
  the card also dismissed it early — a labeled button is a more discoverable
  affordance than an implicit tap target for someone who's still reading.
- **Fixed 2026-07-28 — Recipe Detail's "Condition fit" no longer calls the
  LLM narrator; sources are cited per fact instead (owner-reported):**
  `RecipeDetailScreen` used to call `explanationProvider.explain({ kind:
  'recipe_fit', ... })` and show the result in a narration box above the
  deterministic condition pills/facts — same provider and visual style as
  the Tracker's day recap. In practice the model's phrasing ("...you're
  running pretty low on fiber and protein **today**...") read exactly like
  a day-tracking recap even though `recipe_fit`'s backend prompt never
  mentions a time period — a single recipe's per-serving numbers aren't
  something you've "today" logged/eaten, so that framing was actively
  misleading here, not just redundant. The owner's call: the deterministic
  facts (already correctly worded "X% of the daily Y limit," i.e. this
  dish's share of a target, never implying it's been eaten) are enough on
  their own — removed the narration box, the `explain()` call, and the
  `buildConditionFacts`/`RealExplanationProvider` wiring that only existed
  to feed it. Paired with a second, independently-motivated compliance ask
  in the same conversation: each fact now cites its real source in a small
  font underneath (e.g. "Source: American Heart Association: ..."), via a
  new `getRuleSource(ruleId)` in `engine/conditionEducation.ts` — the same
  `condition-rules.json`-sourced citation `ConditionEducationModal` already
  discloses once at condition-selection time, just keyed by rule ID instead
  of condition ID so it can be re-surfaced next to a specific fact that's
  already on screen. Unlike `getConditionEducationContent` (numeric
  ceiling/floor rules only, since that function's job is disclosing
  dashboard *target values*), `getRuleSource` covers every rule type
  including `flag` rules (e.g. NAFLD's alcohol check) — there's no numeric
  target to omit here, every rendered fact gets its source.
- **Always reached via `navigation.push('AddToPlan', ...)`, never
  `.navigate(...)`** — the owner's specific ask was to avoid a stale
  screen surfacing when sliding one closed while still minimizing wasted
  reloads. `push` guarantees each tap gets a correctly fresh instance
  scoped to that exact recipe, rather than potentially resurfacing an
  older instance (a different recipe/date) still mounted earlier in the
  stack — the actual bug `navigate` risks here, since it jumps back to an
  existing route of the same name instead of creating a new one. This is
  the only code-level change needed: react-native-screens (native-stack's
  own dependency) already deactivates/freezes screens that are covered by
  a newer one, and popped screens unmount normally, so nothing extra was
  needed to avoid wasted reloads — `MealSuggestionChatScreen`'s own
  suggestion request never re-fires just from being popped back to, since
  it isn't tied to a focus effect.
- **Both `MealSuggestionChatScreen` and `AddToPlanScreen` gained an
  explicit "Close" link** (top-right, same style as `PlanMyWeekScreen`'s
  "Exit" link) — discards everything pushed after `Main` in one action
  (the suggestion chat and any "Add to plan" screens on top of it),
  regardless of how many got pushed in one session. **Uses
  `navigation.dispatch(StackActions.popToTop())`, not
  `navigation.navigate('Main')`** — the latter was the initial
  implementation and looked correct in isolated testing, but empirically
  resets `MainTabs` to its own initial tab (Planner) instead of preserving
  whichever tab the user actually came from, since `navigate` treats a
  bare route name with no nested screen specified as a fresh navigation
  target rather than "just get me back to the existing one, unchanged."
  `popToTop` only pops routes off the stack — it never touches the
  remaining route's own nested state — so `Main` reappears exactly as the
  user left it (Tracker still on Tracker, Cookbook still on Cookbook,
  etc.). Found and fixed 2026-07-24 after the owner reported flows feeling
  like Tracker/Planner were "stacking" instead of returning to the same
  main instance — this was the actual mechanism behind that report, not a
  deeper structural issue with the navigator tree itself.
- **Planner: a slot already logged to the Tracker can no longer be
  "Remove"d** — `PlannerScreen` now shows a green "✓ Tracked" badge in its
  place once a filled slot's recipe has actually been logged via the
  Tracker (matched by `recipeId`, same convention as the Tracker's own
  `pendingPlannedMeals` logic), since removing a plan the user already
  acted on doesn't reflect what happened. Only ever applies to *today's*
  slots — logging is always "I ate this now," there's no way to log
  against a future date, so a future day's plan is never marked tracked
  regardless of what's been logged today.
- **"Add to plan"/"Close" tap targets, then rolled out everywhere a recipe
  appears (2026-07-24 follow-up):** the suggestion chat's original "Add to
  plan"/"Close" were plain text links crammed next to the favorite heart —
  hard to tap reliably on a phone. Fixed by restructuring the suggestion
  card: full-width recipe info on top, then a footer row below a divider
  with the heart (now the larger size) on one side and a solid green
  "+ Add to plan" pill button on the other; "Close" became a bordered pill
  in the top-right, same treatment as `PlanMyWeekScreen`'s existing "Exit"
  link. The identical "+ Add to plan" button then got rolled out to every
  other recipe-card surface for consistency — Recipe Detail (below the
  meta line, heart stays in its existing spot next to the title rather
  than being relocated), Recipe List (hidden specifically in `pickMode`,
  since that mode's whole row tap is already "assign to this one slot" —
  a second, different add-to-plan affordance there would be confusing),
  and Cookbook's favorited-recipe rows. Recipe List and Cookbook reach
  `AddToPlanScreen` via `.navigate(...)`, not `.push(...)`, unlike Recipe
  Detail/Meal Suggestion Chat — both are nested (e.g. `CookbookStack ->
  MainTabs -> RootStack`) and `push` can't cross navigator boundaries.
  This is safe (no stale-instance risk) because `AddToPlanScreen`'s own
  data-fetch effect is keyed to its `recipeId` route param, so reusing an
  existing instance via `navigate` still refreshes correctly for a
  different recipe — confirmed both by TypeScript (the composite
  navigation prop-type actually exposes root-level route names to nested
  screens, the same mechanism already relied on for `RecipeDetail`) and by
  a real `RootNavigator` integration test exercising the cross-navigator
  bubble at runtime, not just asserting a mocked `navigate` call.
- **Backdated entries, up to 6 days in the past (owner-requested
  2026-07-22).** The "Today's meals" card gained a 7-day day-strip
  (`data/foodLog.ts`'s `getTrackerWeekDates`, most-recent-first — the same
  rolling window `getRollingWeekRange` already covers, just as date-key
  strings), mirroring `PlannerScreen`'s day-strip but read/log-only, not a
  separate component (the two run in opposite time directions and belong
  to different screens — kept as independent small implementations, same
  precedent as the two rolling-week functions themselves). Confirmed with
  the owner up front: the day-strip **only** changes which day's meals
  card is shown — the Summary Panel below (Day/Week toggle, evaluation,
  micronutrient grid, recap) always stays on literal today/this-week,
  unaffected by day selection. This was the one real scope question here;
  everything else (reusing the same Add Entry search/portion flow, the
  same "Remove" link, the same one-tap "+ Add" for a pending planned meal)
  carries over unchanged, just against `selectedDate` instead of always
  today.
  **Reversed 2026-07-28 — this was a real bug, not a durable scope
  decision.** The owner logged a backdated entry, saw it appear correctly
  in the meals card, and noticed the Summary Panel underneath still read
  0% everywhere — because it was still computing off literal today's
  (empty) entries the whole time, exactly as originally scoped. Confirmed
  by directly inspecting the on-device WatermelonDB SQLite file
  (`food_log`) before touching any code: the entry itself was correct,
  real, non-zero data — the bug was purely that `TrackerScreen.tsx`'s Day
  view never looked at it. Fixed so **Day** mode's evaluation/recap/macro/
  micronutrient grid now follow `selectedDate` instead of always today
  (`selectedDayTotal` replaces `todayTotal`); **Week** mode, Consistency,
  and the daily tracking streak are unchanged — those are genuinely
  meant to stay whole-window regardless of the selected day, per
  `countDaysTracked`'s own doc comment. The recap's `periodLabel` now
  follows along too (`dayPeriodLabel`: "today" / "yesterday" / "on
  {Weekday}"), so the sentence text never disagrees with the numbers
  next to it — `engine/recap.ts`'s `buildTrackerRecap` widened its
  `periodLabel` param from a `'today' | 'this week'` literal union to
  `string` accordingly. Covered by a rewritten backdated-entry test
  (`TrackerScreen.test.tsx`) that deliberately uses a high-sodium entry
  so the test can't pass by coincidence the way a low-sodium one would
  (both "still today" and "correctly the selected day" trivially "Fit"
  when nothing pushes a threshold).
  `AddLogEntryScreen` takes an optional `dateKey` route param — omitted
  entirely (not just `undefined`) for today, so its call into
  `logManualFoodEntry`/`logRecipeEntry` behaves byte-for-byte like before
  this feature existed; only set for a past day, in which case a small
  banner ("Logging for Tuesday, Jul 19") makes the target day unambiguous
  and the entry's `loggedAt` is backdated via `resolveLoggedAt`. A
  backdated entry gets **local noon** on that date, not a real "time
  eaten" the app never captured — arbitrary but unambiguous, and it can't
  collide with/reorder real today-entries the way reusing `new Date()`
  at a different moment could. The one-tap "+ Add" for a pending planned
  meal on a past day uses the same `resolveLoggedAt`, so it backdates too
  instead of silently logging with today's timestamp regardless of which
  day's slot was actually tapped.

## Onboarding notes

- **Two decisions were made with the owner before building this phase**
  (both asked via clarifying questions, not assumed): how the design
  guide's single severity/frequency segmented control should map onto the
  schema's two separate fields (`severity: number`, `frequency: string`);
  and whether `RootNavigator` should gain a real "skip onboarding if
  already completed" check, since Phase 1 always showed Onboarding first
  regardless of prior state. **Superseded 2026-07-24 — see "Symptom
  simplification notes" below: severity/frequency (and free-text notes)
  were removed entirely once confirmed unused by anything downstream.**
- **`RootNavigator` now gates on `hasCompletedOnboarding` before mounting
  the navigator at all.** `initialRouteName` on `Stack.Navigator` isn't
  reactive after first mount, so the whole tree waits behind this
  one-time async DB check (a brief `ActivityIndicator`) rather than
  mounting with a default route and redirecting after the fact.
  "Completed" was originally defined as "at least one condition
  selected" — the same signal `getActiveConditionIds` already exposed,
  reused via `hasCompletedOnboarding` rather than duplicated.
  **Extended 2026-07-24 — see "Decline-skip notes" below:** also true
  once an `onboarding_completion` row exists, so a user who declines
  Health Data Collection Consent and finishes onboarding with zero
  conditions isn't sent back to Welcome on every future launch.
- **The onboarding wizard now covers all 6 steps of the design guide's
  §1.1 flow** — conditions, symptoms, food preferences (this update), and
  notification preferences, bookended by Welcome and Summary.
  `OnboardingStack` is Welcome -> Conditions -> Symptoms ->
  FoodPreferences -> NotificationPreferences -> Summary, in the design
  guide's own order (steps 1-6). Both food and notification preferences
  went beyond Phase 2's original acceptance-criteria list — see the
  implementation plan's Phase 2 addenda.
- **Notification preferences was added after Phase 2 originally
  shipped, at the owner's explicit request** (2026-07-19) — it's not
  part of Phase 2's original acceptance-criteria list in the
  implementation plan; see that file's Phase 2 section for the addendum.
  Two decisions were made building it: whether the digest-vs-per-meal
  check-in granularity choice belongs at onboarding time or only in
  Settings later (owner initially picked Settings-only, then explicitly
  corrected to "ask at onboarding too" — implemented that way, granularity
  chips appear as soon as meal check-ins are toggled on, inside the same
  onboarding step); and how to capture "time of day" without adding a
  native time-picker dependency — solved with curated preset time slots
  (Morning/Midday/Afternoon/Evening/Night) as chips, the same UI
  vocabulary already used elsewhere in onboarding, rather than
  `@react-native-community/datetimepicker` or similar. A real time picker
  is a reasonable future upgrade if minute-level precision turns out to
  matter; revisit `NotificationPreferencesForm`'s `TIME_OPTIONS` if so.
- **The weekly reminder's day and time have no default, enforced in the
  UI, not just the data model** — `NotificationPreferencesForm`'s submit
  button stays disabled (with an explicit hint) until both are chosen, so
  a user can't accidentally proceed past this step with a silently
  assumed day/time. Meal check-ins default to off — reasonable since
  they're explicitly framed as opt-in ("whether wanted at all") in the
  design guide, unlike the weekly reminder.
- **`notification_preferences`/`food_preferences` are both singletons, so
  their saves are upserts** (update the one row if it exists, else create
  it) rather than the wipe-and-rewrite pattern conditions/symptoms use —
  wipe-and-rewrite doesn't really apply to a table that only ever has 0
  or 1 rows.
- **`ConditionPicker`/`SymptomChecklist`/`FoodPreferencesForm`/
  `NotificationPreferencesForm` are genuinely one implementation each,
  reused across two navigators**, per the design guide's explicit "reuse
  the wizard steps as standalone editable screens" instruction. Each
  navigator mounts the shared component via an inline render function
  supplying its own `onComplete`/`submitLabel` (`navigate to the next
  step, "Next"` in `OnboardingStack`; `goBack, "Save"` in `SettingsStack`)
  — not separate screen files with duplicated form logic.

### Food preferences notes (this update)

- **The design guide's food-preferences spec (§1.1, step 4) is one
  sentence naming four sub-categories, only one of which is fully
  specified** ("disliked ingredients: free-form tag input"). Dietary
  pattern names 4 examples then "etc."; allergies/intolerances has no
  enumeration at all; cooking time/equipment explicitly cites "the
  earlier data-source research" (MyPlate Kitchen's filter taxonomy) —
  that research doc isn't in this repo. The PRD has no food-preference
  content whatsoever beyond naming it as a stored data category.
- **All three unspecified lists were confirmed with the owner via
  clarifying questions rather than invented silently:**
  - Dietary pattern (`DIETARY_PATTERN_OPTIONS`): 7 options — Omnivore,
    Vegetarian, Vegan, Pescatarian, Flexitarian, Keto, Paleo. Single-select.
  - Allergies/intolerances (`ALLERGY_OPTIONS`): the FDA/FASTER Act "Big
    9" major food allergens (Milk, Egg, Fish, Shellfish, Tree nuts,
    Peanuts, Wheat, Soybeans, Sesame) plus Lactose intolerance and
    Gluten sensitivity as separate non-allergen options — a real
    regulatory list, same public-authoritative-source approach used for
    condition thresholds (see "Engine notes"), not an invented list.
    Multi-select.
  - Cooking time (`COOKING_TIME_OPTIONS`, single-select) and equipment
    (`EQUIPMENT_OPTIONS`, multi-select): since the design guide's cited
    source isn't available, these are a reasonable proposed taxonomy
    (time bands under 15/15-30/30-60/60+ min; stovetop, oven, slow
    cooker, pressure cooker, air fryer, microwave, no-cook) rather than a
    verified MyPlate Kitchen transcription — owner confirmed building
    with this now rather than deferring the sub-step.
- **Nothing in this step is required** — unlike the weekly reminder
  (explicitly "no default" in the design guide), nothing here has that
  requirement, so the whole step, and every field within it, is
  skippable. `FoodPreferencesForm`'s submit button is never disabled.
- **Disliked ingredients uses a real tag-input pattern**: a `TextInput` +
  "Add" button, with each added ingredient rendered as a removable chip
  (tap to remove) — matching the design guide's Form Controls list
  (§2.5), which names "tag input (disliked ingredients)" as a specific
  reusable component, distinct from the fixed-option chip groups used
  for the other three sub-categories.
- **Array-valued preference fields don't need a `ConditionId`/`SymptomId`-
  style hand-written union synced against JSON content** — allergen/
  equipment ids are just the `value` fields of
  `src/content/foodPreferenceOptions.ts`'s option arrays, defined once,
  no duplication risk.
- **Both saves are wipe-and-rewrite** (delete every existing row, then
  recreate the current selection/entry set) rather than diffed
  create/update/delete. For conditions this is exactly right at this
  scale (max 5 rows, per the cap). For symptoms, this is a scoping
  choice: `user_symptoms`' schema doc comment describes "one logged
  symptom occurrence" (implying a possible future time-series of repeat
  occurrences of the same symptom), but Phase 2's checklist UI models
  "symptoms currently experienced, with one characteristic each" — so
  each `symptomId` appears at most once, and a later phase that wants
  genuine repeat-occurrence logging over time would need to revisit this,
  not just the UI.
- **The condition picker's cap-of-5 "deprioritize" prompt is in-context,
  not a blocking native `Alert`** — per the design guide's explicit "not
  a blocking error" instruction. Tapping a 6th condition shows an inline
  banner naming the pending condition; tapping any of the 5 existing
  selections swaps it in; a "Cancel" link backs out without changing
  anything.
- **Category display grouping**: the catalog stores `renal` and
  `hepatic` as separate `ConditionCategory` values (matching the PRD
  table precisely), but the design guide's onboarding UI groups them
  under one displayed label, "Renal/Hepatic" — `ConditionPicker`'s
  `DISPLAY_GROUPS` handles this as a presentation-only grouping, no
  catalog data change.
- **Symptom body-system grouping adds "Metabolic"**, a 10th group beyond
  the design guide's 9 named body systems — the PRD's symptom table uses
  "Metabolic" for swelling/edema and both red-flag symptoms, which need
  a group to render under; the design guide's prose list just doesn't
  separately name it.
- **The PRD's symptom table actually has 29 rows (27 regular + 2
  red-flag), not 28** — planning docs elsewhere (the implementation
  plan, this README pre-Phase-2) use "28-symptom library" as an informal
  round number. `symptom-library.json` transcribes all 29 faithfully;
  treat "28" elsewhere as the PRD's own shorthand, not a discrepancy to
  fix by dropping a row.

## Testing

Two Jest projects (`jest.config.js`):

- **`data`** — plain Node environment, no RN Haste platform resolution.
  Covers `src/data`, `src/engine`, `src/providers`, and `src/content`.
  This matters: WatermelonDB's
  `SQLiteAdapter` resolves differently depending on the environment —
  under RN it needs a real native module, but under plain Node it falls
  back to a `better-sqlite3`-backed implementation (a WatermelonDB devDependency
  here, Node-only, not shipped in the app bundle). If this project used
  the `jest-expo` preset for these tests, Jest's RN-flavored module
  resolution would pick the native-only build and every test would throw
  `Cannot read properties of undefined (reading 'initializeJSI')`.
- **`app`** — `jest-expo` preset, for component/navigation tests
  (`*.test.tsx`). `src/navigation/__tests__/RootNavigator.test.tsx` renders
  the real navigator and asserts every top-level screen is reachable — this
  is genuine executed verification of the Phase 1 "navigation shell renders
  all top-level screens" acceptance criterion, not just a typecheck, and it
  doesn't depend on a working simulator/emulator build.
  - Requires `@testing-library/react-native@14.0.1`'s new peer package,
    `test-renderer` (not `react-test-renderer`, which RNTL 14 no longer
    uses — React 19 deprecated it). `render()` is also now **async** in
    RNTL 14 — every call site must `await render(...)`.
  - **`fireEvent.press`/`fireEvent.changeText` are also async in RNTL
    14** — the same class of change as `render()`, but easy to miss since
    a single un-awaited `fireEvent.press(...)` immediately followed by an
    awaited `findByText(...)` often still passes (the `findByText` poll
    absorbs the gap). It breaks as soon as a test fires several events
    back-to-back with no await between them: without awaiting, each
    `fireEvent` call reads a stale pre-update closure, so e.g. selecting
    5 chips in a row can silently under-count how many are actually
    selected by the time the last one fires. Always `await
    fireEvent.press(...)` / `await fireEvent.changeText(...)`.
  - You'll see a benign `act(...)` console warning during these tests,
    coming from `@react-navigation/core`'s internal `PreventRemoveProvider`
    state updates. This is an upstream React Navigation + React 19 testing
    timing quirk, not a bug in this app's code — tests pass regardless.
- **Phase 3 additions**, both in the `data` project:
  `src/engine/__tests__/evaluator.test.ts` covers single-condition fit,
  single-condition conflict (a ceiling exceeded outright), the caution
  boundary, floor rules capping at "caution", flag rules, `requires_data`
  rules being excluded from the rollup, and — the acceptance-critical case
  — a genuine multi-condition conflict where the same food fits diabetes
  but conflicts with CKD in one evaluator call, proving the two results
  aren't collapsed into one answer.
  `src/providers/mock/__tests__/MockNutrientDataProvider.test.ts` covers
  the provider's own contract (search, lookup-by-id, all 12 foods
  well-formed) plus two small integration checks against the real
  evaluator.
- **Phase 4 additions:**
  `src/providers/mock/__tests__/SeedRecipeProvider.test.ts` (`data`
  project) covers the provider's own contract (10-20 recipes, search,
  lookup-by-id, every recipe well-formed) plus integration checks against
  the real evaluator, including the PRD Story 2 cross-condition example
  in both directions.
  `src/data/__tests__/activeConditions.test.ts` (`data` project) is a
  real WatermelonDB round-trip: writes `user_conditions` rows, reads them
  back via `getActiveConditionIds`.
  `src/domains/recipes/screens/__tests__/RecipeListScreen.test.tsx` and
  `RecipeDetailScreen.test.tsx` (`app`/jest-expo project) cover
  search-as-you-type, navigation to Recipe Detail with the right id, the
  not-found and empty-active-conditions states, and — the
  acceptance-critical case — a real cross-condition conflict rendered in
  the UI with both conditions' statuses and the specific numeric fact
  behind the conflict, not collapsed to one answer.
  `src/navigation/__tests__/RootNavigator.test.tsx` gained a Cookbook ->
  Browse recipes -> RecipeList -> RecipeDetail integration test and now
  mocks `data`/`data/activeConditions` (see "Recipe UI notes" above) since
  Recipe Detail is reachable from the full navigator tree.
  - You may see a RNTL `waitFor` in `RecipeListScreen.test.tsx`'s search
    test — `VirtualizedList` recycles off-screen cells on its own
    `setTimeout`, not synchronously with a state update, so asserting a
    stale cell's removal needs a moment to settle rather than checking
    immediately after the new cell appears.
- **Phase 2 additions:**
  `src/data/__tests__/userConditions.test.ts`, `userSymptoms.test.ts`,
  and `onboardingStatus.test.ts` (`data` project) are real WatermelonDB
  round-trips covering save/read, the wipe-and-rewrite replace semantics,
  and the onboarding-complete check (`userSymptoms.test.ts`'s original
  severity/frequency-sync case was removed 2026-07-24 along with the
  feature itself — see "Symptom simplification notes" below).
  `src/domains/onboarding/components/__tests__/ConditionPicker.test.tsx`
  and `SymptomChecklist.test.tsx` (`app`/jest-expo project) cover
  pre-populating existing selections, selecting up to the cap, the
  deprioritize prompt on a 6th selection (swap-in and cancel paths),
  and removing a selection. `src/navigation/__tests__/RootNavigator.test.tsx`
  gained the onboarding-wizard-to-Main integration test and the
  skip-if-already-onboarded test, and now mocks all data modules the full
  tree can reach (see the file's own header comment).
- **Notification-preferences additions:**
  `src/data/__tests__/notificationPreferences.test.ts` (`data` project)
  is a real WatermelonDB round-trip covering the null-until-set case and
  the upsert-not-duplicate behavior on a second save.
  `src/domains/onboarding/components/__tests__/NotificationPreferencesForm.test.tsx`
  (`app`/jest-expo project) covers pre-populating existing preferences,
  the submit button staying disabled until both a day and time are
  chosen, granularity chips only appearing once meal check-ins are
  toggled on (and defaulting to digest), and saving with each
  combination.
- **Food-preferences additions (this update):**
  `src/data/__tests__/foodPreferences.test.ts` (`data` project) is a real
  WatermelonDB round-trip covering the null-until-set case, a full save
  with every field populated, an entirely-empty/skipped save, and the
  upsert-not-duplicate behavior on a second save.
  `src/domains/onboarding/components/__tests__/FoodPreferencesForm.test.tsx`
  (`app`/jest-expo project) covers pre-populating existing preferences,
  saving with nothing selected (proving the step is genuinely optional —
  no disabled-submit gating like the notification form has), toggling a
  single-select chip off by tapping it again, independent multi-select
  for allergies vs. equipment, adding/removing disliked ingredients via
  the tag input, and saving the full combination together.
  `RootNavigator.test.tsx`'s full-wizard integration test now walks
  through both steps in the design guide's order (Symptoms ->
  FoodPreferences -> NotificationPreferences -> Summary), and its
  Settings integration test covers reaching both editors. One thing to
  watch for if extending that integration test further: a selected chip
  label can still be ambiguous with recap text on the Summary screen if
  the same word appears in both, since native-stack keeps prior pushed
  screens mounted (not unmounted) — see the code comment where "Vegan" is
  deliberately not asserted there for this reason.

- **Phase 5 additions:**
  `src/engine/__tests__/aggregate.test.ts` (`data` project) covers
  `sumNutrientProfiles` (including the empty-list identity case and
  OR-not-sum boolean flags), `scaleNutrientProfile` (including the 1/7
  weekly-average case), and `computeMacroBreakdown` (percentages summing
  to ~100%, fiber reported as grams not folded into the split, and the
  divide-by-zero guard for a day with nothing logged yet).
  `src/engine/__tests__/micronutrients.test.ts` covers the "two reference
  systems" logic: general-DRI fallback for iron/vitaminD/calcium and for
  potassium with no CKD active, the active-condition rule taking
  precedence when one exists (CKD's potassium ceiling, a different value
  than the general DRI reference), and the DRI-floor-never-conflicts
  philosophy carrying over from the evaluator.
  `src/engine/__tests__/recap.test.ts` covers the no-active-conditions
  prompt, naming the specific condition/fact when something is flagged,
  the all-clear phrasing, and the low-micronutrient callout.
  `src/data/__tests__/foodLog.test.ts` (`data` project) is a real
  WatermelonDB round-trip: manual and recipe-based logging (with portion
  scaling verified numerically), range filtering, most-recent-first
  sorting, deletion, and the `getTodayRange`/`getRollingWeekRange` date
  math.
  `src/domains/tracker/screens/__tests__/TrackerScreen.test.tsx` and
  `AddLogEntryScreen.test.tsx` (`app`/jest-expo project) cover the
  empty/populated states, a genuine multi-condition conflict on an
  aggregated total (the acceptance-critical case, mirroring Phase 4's
  cross-condition test), the Day/Week toggle producing different
  evaluated statuses from the same underlying entries, delete-and-refresh,
  and (in `AddLogEntryScreen`) both the Food and Recipe logging paths,
  portion-scale validation, and changing a selection before submitting.
  `RootNavigator.test.tsx` gained a Tracker -> Add Entry -> back-to-
  Tracker integration test and now mocks `data/foodLog` (partially — its
  pure date-range helpers are left real via `jest.requireActual`, only the
  DB-touching functions are mocked, unlike every other fully-mocked data
  module in that file).
  - `useFocusEffect` (unlike a plain `useEffect`) needs a real navigator's
    focus-tracking context, not just a bare render — `RootNavigator.test.tsx`
    gets this for free since it renders the real navigator tree, but
    `TrackerScreen.test.tsx` renders the screen standalone, so that file
    mocks `@react-navigation/native`'s `useFocusEffect` down to a plain
    `useEffect` for its own scope only.

```bash
npm test          # both projects
npm run typecheck # tsc --noEmit
```

## Native builds (iOS + Android) — resolved on the new Mac (2026-07-20)

The owner moved to a new Mac (macOS 15.7.4 Sequoia, Apple Silicon) specifically to unblock this — the previous machine's Monterey/Xcode 14/CocoaPods toolchain issue is now moot. Both platforms build, install, and run cleanly on a real simulator/emulator, each surfacing (and requiring a fix for) real issues that only show up on an actual native build — none of these were, or could have been, caught by the Jest suites or `tsc`, since those never exercise Metro's real transform pipeline or a real native compile. Full diagnostic trail kept here since these fixes are easy to accidentally regress.

### iOS

1. **CocoaPods**: `brew install cocoapods` — installed cleanly via a bottle (Homebrew's own Ruby, not system Ruby), no LLVM-from-source detour like the old machine needed.
2. **Xcode**: full Xcode.app (not just Command Line Tools) has to come from the App Store — that step requires the owner's own Apple ID interactively, so it isn't scriptable. Once installed, every subsequent command in this repo's workflow uses `DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer` (env var, not `sudo xcode-select -s`) to select it — `xcode-select -s` needs `sudo`, which needs an interactive TTY password prompt that isn't available in an automated/agent shell. `DEVELOPER_DIR` achieves the identical effect (same technique CI systems use) without ever needing root.
3. **`pod install` failure: "multiple dependencies with different sources for `simdjson`"** — `@nozbe/simdjson` ships its own `.podspec`, so React Native's autolinking (`use_native_modules!` in `ios/Podfile`) links it automatically, but `@morrowdigital/watermelondb-expo-plugin` *also* adds an explicit `pod 'simdjson', path: ...` line (WatermelonDB needs the npm-vendored build specifically). The two resolve the same real path two different ways (one relative, one via `node --print require.resolve(...)`), so CocoaPods sees two distinct sources for one pod name and refuses to install. **Fixed** by excluding `@nozbe/simdjson` from autolinking in `react-native.config.js` (new file), leaving the plugin's own explicit line as the only source.
4. **Swift build failure in `expo-modules-jsi`**: `guard milliseconds.isFinite, abs(milliseconds) <= maxJavaScriptDateMilliseconds` in `JavaScriptCodable+Date.swift` fails to compile ("ambiguous use of 'abs'") under this Xcode's newer Swift compiler — a genuine upstream compatibility gap (`expo-modules-jsi` compiles from source at build time via its own `build-xcframework.sh` script, so this surfaces on whatever Xcode the developer has, not just once at publish time). **Fixed** by patching `abs(milliseconds)` to `milliseconds.magnitude`, persisted via `patch-package` (`patches/expo-modules-jsi+57.0.3.patch`, generated with `--exclude` for the package's own build-artifact directories — `apple/Products` etc. — so the patch is a clean 1KB source diff, not a 512KB dump including a compiled xcframework binary) and a root-level `"postinstall": "patch-package"` script, so this reapplies automatically after every `npm install`, on any machine.
5. **Runtime error: "Decorating class property failed. Please ensure that transform-class-properties is enabled and runs after the decorators transform"** — surfaced the first time a real device/simulator build actually exercised WatermelonDB's model decorators (`@field`, `@date`, `@text`, `@readonly`), saving Conditions during onboarding. `app/babel.config.js` had `@babel/plugin-proposal-decorators` (legacy mode) but no explicit class-properties plugin, relying implicitly on whatever `babel-preset-expo` bundles — which doesn't compose correctly with an externally-added legacy-decorators plugin. **Fixed** by adding `@babel/plugin-transform-class-properties` explicitly, `loose: true` to match.
6. **Follow-on runtime error: "Class private methods are not enabled"** — adding class-properties explicitly (previous fix) suppressed `babel-preset-expo`'s own bundled private-methods handling, breaking unrelated RN internals using `#privateMethod()`. **Fixed** by also adding `@babel/plugin-transform-private-methods` and `@babel/plugin-transform-private-property-in-object`, all three at matching `loose: true` (Babel throws if they disagree).
7. **Follow-on runtime error (LogBox red screen): "Cannot assign to read-only property 'NONE'"**, thrown from React Native's own `Event.js` (`static +NONE: 0;` — Flow's `+` variance sigil, a type-only declaration with no real value). Babel always runs top-level `plugins` before any `presets` (including `babel-preset-expo`), so the class-properties plugins added in fixes 5-6 were running *before* the preset's bundled Flow-stripping — misreading RN core's Flow type annotations as real property assignments. **Fixed** by adding `@babel/plugin-transform-flow-strip-types` explicitly, first in the `plugins` array, so Flow types are always stripped before class-properties/decorators run regardless of preset ordering.
   - Final plugin order in `babel.config.js`: `flow-strip-types` → `decorators (legacy)` → `class-properties` → `private-methods` → `private-property-in-object`, all newly-added plugins pinned as explicit `app/package.json` devDependencies (previously only transitively present).
8. **End-to-end verified**: fresh install (app uninstalled + uninstalled app's local data wiped via `xcrun simctl uninstall`, reinstalled from scratch) walks through the full onboarding wizard and saves cleanly — confirmed directly by the owner in the simulator.

### Android

1. **Toolchain, all via Homebrew, no Android Studio GUI wizard needed** (owner's choice was full Android Studio for the IDE — `brew install --cask android-studio` — but the actual SDK provisioning below uses the standalone command-line tools so none of it blocks on Studio's first-launch wizard):
   - `brew install --cask android-commandlinetools` → `sdkmanager`/`avdmanager` at `/opt/homebrew/share/android-commandlinetools`.
   - JDK: **not** `brew install --cask temurin` (that's a `sudo`-requiring `.pkg` installer, same no-TTY problem as `xcode-select -s`) — instead `brew install openjdk@17` (a plain formula, no root needed), used via `JAVA_HOME=/opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home` directly rather than the `sudo ln -sfn .../ /Library/Java/JavaVirtualMachines/...` symlink step Homebrew suggests (also `sudo`-gated, also unnecessary — nothing here needs the system-wide `java_home` registration).
   - `sdkmanager` install list: `platform-tools`, `platforms;android-35`, `platforms;android-36`, `build-tools;35.0.1`, `build-tools;36.0.0`, `emulator`, `system-images;android-36;google_apis;arm64-v8a` (arm64, not x86_64 — native on Apple Silicon, not emulated). Licenses accepted non-interactively via `yes | sdkmanager --licenses`.
   - AVD: `avdmanager create avd -n Pixel_9_API_36 -k "system-images;android-36;google_apis;arm64-v8a" -d pixel_9`, booted headless with `emulator -avd Pixel_9_API_36 -no-boot-anim &`.
   - `android/local.properties` needs `sdk.dir=/opt/homebrew/share/android-commandlinetools` written manually — `expo prebuild` doesn't infer it from `ANDROID_HOME` if the SDK wasn't findable when prebuild ran.
2. **Build failure: `MainApplication.kt:6:34 Unresolved reference 'JSIModulePackage'`** — `@morrowdigital/watermelondb-expo-plugin` (its own README says "tested against Expo SDK 49 and 50") injects Android JSI wiring built for RN's old bridge architecture: an import of `com.facebook.react.bridge.JSIModulePackage` and (when its Kotlin template-matching succeeds) a `getJSIModulePackage()` override. Neither concept exists in RN 0.86's bridgeless New Architecture — the class itself is gone, and Expo 57's generated `MainApplication.kt` (built around `ExpoReactHostFactory.getDefaultReactHost(...)`) has no matching override hook for the plugin's template-string replace to even find, so it partially applies (broken dead import) without applying the actual override. **Fixed** by setting the plugin's own documented escape hatch, `{ "disableJsi": true }`, in `app.json`'s plugin config — this cleanly skips the entire chain (settings.gradle entry, build.gradle changes, proguard rule, and the broken `MainApplication.kt` injection) rather than just the one broken line. Trade-off: WatermelonDB falls back to its standard async bridge adapter instead of the JSI-accelerated one (confirmed via the expected `[🍉] JSI SQLiteAdapter not available… falling back to asynchronous operation` warning at launch) — a performance-only cost, not a functional one; re-enable if/when the plugin (or WatermelonDB's own install docs) ships New-Architecture-compatible Android JSI wiring.
3. **End-to-end verified**: `npx expo run:android` builds, installs, and launches on the `Pixel_9_API_36` emulator; WatermelonDB schema sets up successfully; Settings → Conditions renders real saved data and accepts new selections with zero crashes/exceptions in `adb logcat` throughout.

### If either regresses

- Re-run `npm install` at the repo root first — `patch-package`'s `postinstall` reapplies the `expo-modules-jsi` patch automatically; if it fails to apply cleanly, the upstream package version likely changed and the patch needs regenerating (`npx patch-package expo-modules-jsi --exclude "apple/(Products|\.DerivedData|\.generated|\.swiftpm|\.xcframework-slices|\.build)/"` after re-applying the one-line `.magnitude` fix by hand).
- `babel.config.js`, `react-native.config.js`, and `app.json`'s `disableJsi` option are real source files, not local machine state — they travel with the repo and shouldn't need to be re-discovered on a third machine.
- `ios/` and `android/` are both gitignored and regenerated via `expo prebuild` — never hand-edit generated files there expecting them to persist; fix the underlying config (Podfile via `react-native.config.js`/the Expo plugin, or `app.json`) and re-run prebuild instead.

## AWS

Phases 1-5 had zero AWS dependency. **Phase 6 (AWS Backend Proxy) adds the
first real one** — see "Phase 6 notes" below.

## Phase 6 notes

**Infra was found completely torn down at the start of this phase** — all
3 Phase 0 stacks and the `diet-app/api-keys` secret were gone from the AWS
account (checked us-east-1/us-east-2/us-west-2), despite the plan marking
Phase 0 as deployed/verified. Owner confirmed this was expected (cost
management between sessions) and asked for a redeploy — `infra/README.md`
now documents 4 stacks, not 3 (added `DietAppGuardrails-<env>`).

**Real `NutrientDataProvider` implementation** (`app/src/providers/real`) —
same interface as the Phase 3 mock, calling the deployed backend instead of
canned data:
- **Search restricted to USDA Branded Foods only** (owner-confirmed
  decision) — the only USDA data type with label-declared added sugar and
  free-text ingredient lists. Foundation/SR Legacy/Survey data lack both,
  which would otherwise force silent defaults on safety-relevant fields for
  a much larger share of results.
- **`omega3G`** has no single USDA field — summed from the individual n-3
  fatty acids (18:3/20:5/22:5/22:6) in `backend/src/config/nutrientMap.ts`.
- **The 3 boolean flags** (`containsArtificialDyes`,
  `containsArtificialPreservatives`, `containsAlcohol`) have no structured
  USDA field at all — approximated via keyword-matching a Branded food's
  ingredient text (owner-confirmed decision among 3 options offered; the
  accepted tradeoff is real false-negative risk on a flag that can produce
  "conflict" — see `backend/src/services/ingredientFlags.ts`'s doc comment).
- Nutrient mapping verified against 5 real lookups (chicken breast variants)
  plus a full client-side end-to-end run (see "Verification" below) — values
  look sane, the artificial-preservative flag correctly fired on a real
  ingredient list during testing.

**Client-side Cognito sign-in + SigV4 signing** (`app/src/providers/real/
cognitoCredentials.ts`, `signedFetch.ts`) — no login, one anonymous identity
per app install, scoped to `execute-api:Invoke` on this one API and nothing
else. Required adding `@aws-sdk/client-cognito-identity`,
`@aws-sdk/signature-v4`, `@smithy/protocol-http`, `@aws-crypto/sha256-js`
(the last one specifically because it's pure JS — no native crypto module
needed beyond the `getRandomValues` polyfill below). A real bug this
component's own test suite caught before it shipped: `new URL('/usda/
search', apiBaseUrl)` silently drops the API's `/prod` stage path because a
leading slash makes `URL` resolve it as origin-relative — fixed in
`signedFetch.ts` by stripping the leading slash before resolving against the
base.

**Crypto polyfill required** (`app/src/polyfills/webCrypto.ts`, imported
first in `index.ts`) — Hermes has no built-in `global.crypto.getRandomValues`,
which the AWS SDK needs. `expo-crypto` provides the underlying secure-random
implementation but as its own API surface (`Crypto.getRandomValues`), not a
global polyfill — confirmed via Expo's own SDK 57 docs before adding this
(per `AGENTS.md`), rather than assuming `react-native-get-random-values` (a
second native module) was still necessary.

**Bedrock Guardrails** (`infra/lib/guardrails-stack.ts`) — two denied
topics per the PRD: diagnostic/treatment/medication-dosage claims, and
symptom-to-condition/nutrient causal claims. **Claude Code drafted this
wording for owner review** (owner's explicit choice among 2 options
offered) — treat it as a first draft to red-team against real prompts
before Phase 7 wires a live prompt to it, not a final legal-reviewed
policy; the PRD itself calls for a healthcare regulatory attorney review
before public launch. One real constraint hit while deploying: Bedrock's
default (CLASSIC tier) topic-definition length cap is much shorter than a
first draft assumed (~200 characters) — both definitions were shortened to
fit rather than switching to the STANDARD tier, which requires cross-region
inference and would have added complexity not otherwise needed here.

**Wired in as the app's default provider 2026-07-22** — `AddLogEntryScreen.tsx`
now instantiates `RealNutrientDataProvider`, once the owner confirmed the
backend was actually deployed (all 4 CDK stacks `*_COMPLETE` in the real
AWS account) and the USDA key was genuinely loaded (not the CDK
"REPLACE_ME" placeholder — confirmed via the secret's `LastChangedDate`
sitting well after its `CreatedDate`, without ever reading the key's real
value). Verified live end-to-end before the swap was trusted: a throwaway
script replaying `cognitoCredentials`/`signedFetch`'s exact logic hit the
real Cognito Identity Pool and API — real `GetId` → real
`GetCredentialsForIdentity` → real SigV4-signed `/usda/search?query=cheerios`
(13+ real Branded Foods matches) and `/usda/food/{fdcId}` (a full, real
nutrient profile), both 200s. Real USDA search results are much larger and
less curated than the old 12-food mock catalog (inconsistent
capitalization/naming, occasional sparse nutrient panels even within
Branded Foods) — a real UX shift, not just a data-source swap, worth
knowing if search results look messier than the old fixed list did.
Screen-level tests (`AddLogEntryScreen.test.tsx`, `RootNavigator.test.tsx`)
mock `RealNutrientDataProvider` by delegating to the real
`MockNutrientDataProvider` class, so they keep exercising the same UI
wiring/fixtures without a live network call.

**Verification performed** (all without ever printing the real USDA key
value in any command output):
- Backend: 1 real search (25 Branded-Food results) + 5 real food-detail
  lookups via `aws apigateway test-invoke-method`, satisfying the phase's
  "at least 5 real lookups" AC.
- Full client-side path: a throwaway script (not committed) ran the actual
  `cognitoCredentials`/`signedFetch` code against the live Cognito Identity
  Pool and API — real `GetId` → real `GetCredentialsForIdentity` → real
  SigV4-signed `/usda/search` and `/usda/food/{fdcId}` calls, both 200s with
  real mapped data.
- Auth is genuinely enforced, not just configured: an unsigned request to
  the same endpoint returns 403 (checked both via plain `curl` and inside
  the verification script).
- Guardrail tested via `aws bedrock-runtime apply-guardrail` against both
  denied-topic example prompts (correctly `GUARDRAIL_INTERVENED`) and a
  benign grounded-fact phrase representative of what Phase 7's real
  narration will produce (correctly passed through with no intervention).

## Phase 7 notes

Wires the Phase 3/5 computed facts into a real Bedrock call
(`backend/src/services/bedrockExplain.ts`, `POST /explain`), behind an
`ExplanationProvider` interface (`app/src/providers/ExplanationProvider.ts`)
with a mock and a real implementation — same pattern as
`NutrientDataProvider`. **Unlike Phase 6's `RealNutrientDataProvider`, the
real `ExplanationProvider` *is* wired in as the app's default** in
`RecipeDetailScreen` and `TrackerScreen` — the plan's own gating condition
("swap once Bedrock model access is confirmed") was already satisfied back
in Phase 0, and the owner's confirmed decisions (automatic-on-view,
cached-per-input, silent-fallback-on-failure) describe live behavior, not
an opt-in stub.

**Decisions confirmed 2026-07-21** (owner asked when ambiguous, per the standing directive):
- **Model:** Claude Haiku 4.5 (already confirmed live in Phase 0) over Sonnet, given the PRD's cost-sensitivity emphasis and that narration here is short/templated-in-spirit, not open-ended reasoning.
- **Trigger pattern:** automatic on view, cached per exact request (in-memory `Map`, keyed by `JSON.stringify(request)`) — matches the design guide's mockups, which show narration as always-present, not opt-in.
- **Failure fallback:** silent — Recipe Detail shows only the (unchanged, Phase 4) facts with no narration paragraph; the Tracker falls back to the Phase 5 template recap (`engine/recap.ts`), never a blank recap box or a visible error state.
- **UI integration:** narration sits *alongside* the existing raw per-rule facts (above them), never replacing them — keeps the grounding facts visibly on-screen as trust-building transparency.

**Two independent safety nets sit between Bedrock's raw output and the screen:**
1. The Phase 6 Bedrock Guardrail (server-side) — verified live via `apply-guardrail`.
2. `app/src/engine/groundingCheck.ts` (client-side) — extracts every digit-based number from the narration text and rejects it (falls back, same as any other failure) if it cites a number absent from the exact facts this request sent. This is the PRD's "grounding test harness" made real at runtime, not just a test-time tool — unit tested, and it's what would have caught a real bug found during manual testing (see below).

**Two real bugs found and fixed via manual live testing against the deployed Guardrail, not caught by unit tests alone:**
- The original system prompt *itself* — which explicitly told the model not to diagnose/make causal claims — got blocked by the Guardrail's own topic classifier, since discussing the denied topics even to prohibit them reads as topically similar to the classifier. Fixed by rewording the prompt to describe desired behavior positively/behaviorally, without restating denied-topic trigger phrases (see the doc comment in `bedrockExplain.ts`). This also surfaced that the symptom-causal-claim instruction isn't needed at all in Phase 7 (today's facts never mention symptoms) — removed rather than fought with; Phase 9 (Symptom-to-Nutrient Correlation) will need to solve this classifier problem properly, since it can't avoid the topic entirely.
- A guardrail-blocked `InvokeModel` call returns **200 with real substituted refusal text**, not an error and not an empty response — left unhandled, that refusal text has no numbers in it, so it would have *passed* the grounding check and been shown to the user as if it were a real explanation. Fixed by checking the response's `amazon-bedrock-guardrailAction` field and throwing when it's `"INTERVENED"`, routing it through the same fallback path as any other failure.

**A real, separately-diagnosed AWS account issue was hit and resolved along the way:** every `InvokeModel` call — even with the owner's own full-admin credentials — failed with an AWS Marketplace subscription `AccessDeniedException`, despite Phase 0 having verified this exact model working live on 2026-07-19. Root cause: current-generation Claude models are AWS Marketplace-listed, and Bedrock's console now states a user with Marketplace permissions must invoke the model once via the console to enable it account-wide — a plain IAM policy grant (the account's IAM user already had full `AdministratorAccess`) was not sufficient on its own. Resolved by the owner invoking Claude Haiku 4.5 once in the Bedrock console Playground.

**Known operating characteristic, not a bug to chase to zero:** the Guardrail's topic classifier sits close to a decision boundary for hypertension/sodium-caution narration specifically — manual testing found it blocks a single-fact "Hypertension: caution, sodium" narration consistently, while a two-fact diabetes/iron tracker recap passed cleanly on every attempt (3/3), and several rephrasings of the hypertension case passed 4/5. This is genuine classifier-level noise (confirmed by testing near-identical phrasings directly against `apply-guardrail`, which returned different verdicts), not a deterministic rule that better prompt engineering can fully eliminate. The silent-fallback design handles this correctly by construction — when it happens, the user simply sees the existing deterministic facts (Recipe Detail) or the template recap (Tracker), never a broken or blocked-looking screen.

## Phase 8 notes

Conversational meal suggestion: a free-text query, pre-filtered candidates
from the Phase 4 seed corpus, and a real Bedrock call (`POST /suggest`,
`backend/src/services/bedrockSuggest.ts`) that selects and narrates from
that pre-filtered set only — never a freely generated dish. New provider
pair, same pattern as `ExplanationProvider`:
`app/src/providers/MealSuggestionProvider.ts` /
`mock/MockMealSuggestionProvider.ts` / `real/RealMealSuggestionProvider.ts`.

**Decisions confirmed 2026-07-21** (owner asked when ambiguous, per the standing directive):
- **Entry point:** a button on the Cookbook tab ("Ask for a suggestion") opens `MealSuggestionChatScreen` as a root-level native modal (`presentation: 'modal'`, same tier as `RecipeDetail`/`AddLogEntry`). The design guide ties meal suggestions to the Planner tab's weekly-grid "suggestion sheet," but that UI was never built in any numbered phase (Planner is still a Phase-1 placeholder) — a new 6th tab was considered and rejected, since the design guide's confirmed 5-tab IA says not to deviate without checking in.
- **Conversation mode:** single-turn only — one query, one set of results, no conversation history/state kept across asks.
- **Preference pre-filter scope:** rather than filter on condition-fit alone (leaving food preferences a permanent gap), all 15 seed recipes were hand-tagged with `dietaryPatterns`/`allergens`/`timeBand`/`equipment` (`app/src/providers/mock/recipes.ts`), reusing the exact enums the Phase 2 food-preferences step already captures (`content/foodPreferenceOptions.ts`) — no new taxonomy invented.
- **Model:** Claude Haiku 4.5, same reasoning as Phase 7.

**Tagging is hand-judgment, not sourced data** — same status as the Phase 2 cooking-time/equipment taxonomy itself. Per recipe: `dietaryPatterns` lists every pattern the recipe is compatible with (e.g. a vegan dish is also vegetarian/pescatarian/flexitarian/omnivore-compatible; `keto`/`paleo` were judged from each recipe's actual ingredients, not just its per-serving carb count in isolation, though low-carb recipes with no grains/legumes/dairy did drive most of the paleo tags). `allergens` are the Big-9+lactose/gluten allergens literally named in that recipe's own ingredient list, not a keyword-matched heuristic (unlike Phase 6's `ingredientFlags.ts`, which has to guess from real USDA text at runtime — the seed corpus is fully under our control, so precise per-recipe tagging was simpler and more accurate than reusing that heuristic here). `timeBand` reflects hands-on/active time, not total elapsed time — e.g. overnight oats is tagged `under_15` (a few minutes of active prep) rather than `over_60` (its total elapsed wait time), since a user asking for something "quick" is almost certainly asking about active effort, not passive waiting.

**Filter strength is deliberately mixed, not uniformly hard** (`engine/mealSuggestionFilter.ts`): condition **conflict** (not caution), dietary-pattern mismatch, a selected allergen, and a disliked-ingredient substring match are all hard excludes — the recipe is never sent to the LLM as a candidate at all. `cookingTimePreference`/`equipment` are deliberately *not* filtered here; they're passed to the LLM as context instead. Hard-filtering on every preference simultaneously against a fixed 15-recipe corpus risks an empty candidate set for a reasonably common combination — an honest empty state ("no recipes match") is fine when it's actually true, but over-filtering into a false empty state isn't.

**Pre-filtering runs entirely client-side**, before any network call — consistent with the architecture's "backend never sees medical history" constraint. The backend only ever receives the free-text query plus an already-filtered candidate list of recipe metadata + condition-fit `GroundedFact[]` (the same shape Phase 7 already sends), never raw conditions/symptoms/preferences.

**Two-layer grounding-by-id check, this phase's equivalent of Phase 7's numeric grounding check:** a forced Bedrock tool-use call (`select_recipes`, via `tool_choice`) returns structured `{recipeId, reason}` picks instead of free text to parse. Both the backend (`bedrockSuggest.ts`, which already has the candidate list in-hand) and the client (`engine/recipeGroundingCheck.ts`, defense-in-depth) independently verify every returned `recipeId` exists in the exact candidate list that request sent, throwing rather than dropping/substituting on any mismatch — directly enforcing this phase's "never a fabricated recipe" acceptance criterion. The same Guardrail from Phase 6/7 is applied to this call too (shared `GUARDRAIL_ID`/`GUARDRAIL_VERSION`, and the same `EXPLAIN_MODEL_ID` env var — deliberately not duplicated, since both features use the same model choice).

**No silent fallback content of its own, unlike Phase 7:** because this is single-turn, there's no prior narration or template recap to fall back to. On any failure (network error, guardrail intervention, a failed grounding check), `MealSuggestionChatScreen` falls back to showing the plain pre-filtered candidate list itself — unranked, un-narrated, but still real, safe, and already computed — with a short note that personalized suggestions aren't available right now. Never a blank or broken-looking screen, same posture as every other LLM-touching phase.

**A real, pre-existing regression in Phase 6/7's Cognito flow was found and fixed via live iOS simulator testing, not caught by any unit test:** every real network call the client makes — Phase 6/7's `/explain` included, not just this phase's new `/suggest` — was silently falling back with zero requests ever reaching the Lambda (confirmed via CloudWatch: nothing logged despite the UI showing the designed silent-fallback state). Root cause, found by temporarily logging the swallowed error: `@aws-sdk/client-cognito-identity` has no modern package.json `"exports"` map, so Metro resolves its plain Node runtime config, which unconditionally calls `emitWarningIfUnsupportedVersion` from `@aws-sdk/core/client` — but `@aws-sdk/core` *does* have a modern `"exports"` map with a `"react-native"` condition, so Metro resolves that one import through the React-Native-targeted build instead, where the same function is deliberately stubbed as `Symbol.for("node-only")` (there's no RN equivalent). Calling the stub threw `TypeError: Symbol(node-only) is not a function` on every real credential fetch — a genuine cross-package version mismatch between two AWS SDK v3 packages, not a bug in this repo's own code, and not something more Metro resolver config could fix (the two packages disagree with each other about which "profile" to resolve to). Fixed by removing the `@aws-sdk/client-cognito-identity` dependency entirely and calling Cognito Identity's `GetId`/`GetCredentialsForIdentity` directly via two plain, unsigned `fetch` calls (`cognitoCredentials.ts`) — these operations are unauthenticated by design (the whole point of an unauthenticated identity pool), so no request signing was ever needed for them regardless. A separate, unrelated Metro bundling error surfaced first during this same investigation (`Unable to resolve module node:http` from `@smithy/credential-provider-imds`, pulled in only via backend's `@aws-sdk/client-bedrock-runtime` dependency sharing a hoisted root `node_modules` in this npm-workspaces monorepo) — fixed with a new `app/metro.config.js` that resolves any `node:`-prefixed import to an empty module, safe here since nothing reachable from the app actually needs a real Node core module. Both fixes are permanent, not band-aids: the `@aws-sdk/signature-v4`/`@smithy/protocol-http`/`@aws-crypto/sha256-js` combination `signedFetch.ts` uses for the app's *own* SigV4-signed API Gateway calls has no such issue (confirmed live — every `/explain` and `/suggest` call now reaches the Lambda and returns real Bedrock narration, verified via CloudWatch logs and on-device screenshots).

**A second regression, this one introduced later by the MyPlate ingestion (not caught until real device testing 2026-07-22, months of elapsed project time after the corpus grew):** this whole pipeline — both this phase's free-text chat and Phase 11's per-slot sheet — was built and tested against the fixed 15-recipe seed corpus, where "send every surviving candidate to the LLM and let it read the query" was safe. Once the MyPlate ingestion grew the corpus to ~1,087 recipes, `filterCandidateRecipes` (condition/preference-only, never query-aware) started passing the *entire* corpus through as candidates for any request with no active conditions and no strict food preferences — confirmed live via CloudWatch: `/suggest` was throwing `Too many requests sent to ApplyGuardrail: ... text units per second limit exceeded` on nearly every real request, silently falling back to an unranked, query-blind candidate dump every time (the "Personalized suggestions aren't available right now" note, appearing far more than the phase's original "never a blank screen" fallback was ever meant to). Root cause confirmed by hand-replaying the exact request the client would send against the real deployed API: a 2-candidate payload succeeded; the real ~1,087-candidate payload is what actually trips the Guardrail's throughput quota, not a content-policy block.

Fixed with a new `shortlistCandidatesByQuery` (`engine/mealSuggestionFilter.ts`) inserted between the existing condition/preference filter and the Bedrock call, in both call sites: keyword-matches the query against each candidate's name/description/ingredients (same technique `SeedRecipeProvider.searchRecipes` already uses for Browse Recipes, filtering out words under 4 characters as filler rather than maintaining a stopword list), sorts matches first, and pads with the remaining candidates (already favorites-first) up to a fixed cap (`MAX_SUGGESTION_CANDIDATES = 20`, matching this pipeline's original verified scale) if too few keyword-match. Both `MealSuggestionChatScreen` and `PlannerSuggestionSheetScreen` now build their fallback content from this shortlisted list too, not the unfiltered candidate list — so even the fallback path is query-relevant now, not just the successful-LLM path. Re-verified live against the real deployed API and the real ~1,087-recipe corpus after the fix: filtering "something for dinner that won't blow my sodium budget" through the real no-conditions/no-preferences worst case now sends exactly 20 candidates and returns real, query-relevant picks (baked fish, lemon chicken, etc.), not a fallback.

## Phase 9 notes

Wires the Phase 2 symptom log and Phase 5 tracked intake into the
deterministic engine: for every currently-logged (non-red-flag) symptom,
checks its associated nutrient(s) against a general-population reference
(never condition-gated — this runs regardless of active conditions).
Red-flag symptoms (excessive thirst/frequent urination, unexplained rapid
weight loss) bypass all of that and show a direct clinician-referral
banner instead.

**Decisions confirmed 2026-07-21** (owner asked when ambiguous, per the standing directive):
- **Nutrient coverage:** extend `NutrientProfile` now (11 new fields) rather than mark most of the PRD's 28 symptoms `requiresData` for lack of a tracked nutrient. This was the bigger of two options offered — it meant backfilling realistic values across all 12 mock foods and 15 seed recipes, extending the DRI reference table, and extending the (still-inactive) real USDA nutrient-number map, rather than just adding the symptom-correlation logic against the existing 8-ish covered nutrients.
- **UI placement:** the Tracker's existing micronutrient grid, per the design guide's own instruction ("a highlighted row in this same micronutrient list... rather than a separate screen") — no new screen. A nutrient already in the fixed 4-row grid (Iron/Vitamin D/Potassium/Calcium) gets a "May relate to logged X" caption added to its existing row (its value/limit/status stay exactly what they already were — a condition-rule reference, if one applies, is never overridden by the correlation's own always-general-reference computation); a nutrient outside the fixed 4 gets a new row.
- **Red-flag UI:** a persistent banner on the Tracker screen (`RedFlagBanner`), using the design guide's reserved Alert Red / "Alert-caution banner" component, shown whenever a red-flag symptom is currently logged. Structurally guaranteed never to co-occur with a nutrient note for that same symptom — a red-flag symptom's `symptom-nutrient-mapping.json` entry carries empty `nutrientRules` by construction, so `engine/symptomCorrelation.ts` has nothing to evaluate for it even if the runtime logic were wrong elsewhere.

**Narration approach — tried real LLM narration first, replaced it with a deterministic template after live Guardrail testing, both decisions owner-confirmed:** the phase originally shipped with a real Bedrock call (`ExplanationProvider`, `kind: 'symptom_correlation'`), accepting an expected-higher Guardrail fallback rate rather than fighting the classifier's wording sensitivity. Live testing against the deployed Guardrail (`aws bedrock-runtime apply-guardrail`) then measured that rate directly: **~80% of realistic symptom-correlation outputs were blocked**, and — more importantly — the block was structural, not a phrasing problem. A nutrient fact alone passed; a symptom name alone passed; but *any* output mentioning both together was blocked by the `SymptomToConditionOrNutrientCausalClaim` topic on topical proximity alone, even with zero causal language ("two things stood out this week: iron intake at 40%, and a logged symptom of persistent fatigue" — still blocked). Confirmed structural, not fixable via wording, by two further rounds of narrowing the topic's own definition and even removing its examples entirely — identical block pattern each time, byte-for-byte. (The guardrail was restored to its original CDK-defined wording afterward; `cdk diff` confirmed zero drift.)

Given the grid's highlighted rows already carry every safety-relevant fact regardless of whether narration succeeds, the LLM call was paying (in both Bedrock and Guardrail per-call fees) for phrasing polish on information already fully displayed, at a ~20% success rate — not a good trade. The `symptom_correlation` `ExplanationProvider` kind, its backend prompt branch, and its `/explain` route validation were all removed rather than left as dead/untested-in-practice code paths. In their place, `engine/symptomCorrelation.ts`'s `buildSymptomCorrelationNote` builds the same correlation-only-plus-clinician-referral sentence deterministically — same information, zero AWS cost, no possibility of the classifier intervening on text that never leaves the device. Unlike the Tracker recap, there's no "narration succeeded vs. fell back to a template" duality here anymore — the template *is* the only implementation, so it's either shown (something noteworthy) or the box doesn't render at all (nothing to add). **Superseded 2026-07-24 — see "Nutrient caption notes" above: this reasoning missed a real compliance problem the Guardrail's block rate was actually (imprecisely) catching, and `buildSymptomCorrelationNote` has since been deleted.**

**Two content-integrity gaps a hand-authored 29-entry JSON mapping table would otherwise have hidden silently, both caught by a dedicated test (`content/__tests__/symptomNutrientMapping.test.ts`) rather than at runtime:** `omega3G` and `fiberG` were referenced by several symptom rules (dry skin, brain fog, chronic constipation, etc.) but had no entry in the general-population DRI reference table — every condition-rules.json floor for those two is condition-specific (hyperlipidemia's fiber floor, ADHD's omega-3 floor), and neither had ever needed a *general* population reference before this phase, since symptom correlation is the first feature to check a nutrient regardless of active conditions. Fixed by adding both to `nutrient-reference-values.json`, reusing the same numeric target each condition rule already cites (28g fiber, 1.6g omega-3) as the general-population figure too. A second, real backend gap, since fixed alongside the narration-approach reversal above: `/explain`'s own request-body validation (`api.ts`) briefly only accepted `"recipe_fit"` and `"tracker_recap"` as valid `kind` values while `bedrockExplain.ts`'s prompt-building logic already had (and fully unit-tested) a `symptom_correlation` branch — every unit test for the prompt logic passed while a real request through the actual API route would have been rejected with a 400 before ever reaching Bedrock. Caught by adding a route-level test for the new kind, not by the prompt-logic tests alone — the same "test the seam, not just the unit" lesson as Phase 7's guardrail-intervention bug. (Both the kind and its route validation were later removed entirely along with the rest of the LLM approach — the test that caught this gap was removed too, since there's nothing left to regress.)

## Nutrient caption notes

A real compliance gap in Phase 9 above, reported directly by the owner after reading FDA/FTC structure-function-claim guidance: the Tracker's per-nutrient gauges (`NutrientGauge`'s "May relate to logged {symptom}" caption) and its "Symptom notes" box (`buildSymptomCorrelationNote`) both paired a **live, personalized computed value** with a **named symptom** — e.g. "Iron: 12% of Daily Value" next to "which may relate to your logged persistent fatigue." FDA/FTC guidance treats that pattern as an impermissible disease/symptom-mitigation claim rather than a permitted structure/function claim, *regardless of hedging language* ("may relate to," "is associated with" — the hedge doesn't matter, the pairing itself is the problem). A permitted structure/function claim describes a nutrient's normal biological role in general ("Iron helps maintain normal red blood cell production"); it never references the user's own data or a named ailment.

**The Guardrail angle, and why this isn't a Guardrails/Bedrock fix.** Neither piece of risky text ever touched Bedrock — both were 100% client-side deterministic templates, by Phase 9's own explicit design (see that section's "Narration approach" above: the whole point of the deterministic template was that it runs "with no possibility of the classifier intervening on text that never leaves the device"). In hindsight, that framing had it backwards. Phase 9's live Guardrail testing found the `SymptomToConditionOrNutrientCausalClaim` topic blocked ~80% of realistic symptom-correlation outputs, and concluded that was a structural over-block to engineer around. Rereading it against this compliance requirement: the Guardrail's instinct — treat symptom+nutrient co-mention as high-risk — was substantively correct, just imprecise about *why* (it flagged on topical proximity, not the real distinguishing factor: whether the content pairs a symptom with the *user's own live data*). Routing the content through a path Guardrails don't cover didn't resolve that risk, it just removed the one safety net that existed for it. See `backend/src/services/bedrockExplain.ts`'s updated doc comment for the corrected reasoning, preserved alongside the original for the historical record. Net effect for this fix: no Guardrails config change, no Bedrock involvement at all — the fix is entirely in the deterministic copy itself.

**The fix, by file:**
- **`engine/nutrientStructureFunctionCaptions.ts`** (new) — a static `Partial<Record<NutrientKey, string>>` covering all 19 nutrients `content/nutrient-reference-values.json` defines, each a short, generic, FDA-structure-function-style sentence ("Potassium supports normal muscle contraction and nerve signaling," "Vitamin C supports normal collagen formation and immune function," etc.). No citation needed the way condition-rules.json's numeric thresholds need one — these are standard, uncontroversial claims about a nutrient's textbook biological role, not a specific quantitative fact.
- **`NutrientGauge.tsx`** — now takes a `nutrient: NutrientKey` prop (replacing `relatedSymptoms?: string[]`) and renders that nutrient's structure/function caption **unconditionally, on every row** — not just rows a symptom happened to flag. Consistent captioning across every row was a deliberate choice, not just a side effect of the fix: showing a caption only on flagged rows would itself have been a tell that something's different about "this" row, working against the goal of making every row read as generic education.
- **`TrackerSummaryPanel.tsx`** — the entire "Symptom notes" box (and its `symptomCorrelationNote` prop) is gone, not reworded; there was no way to keep a symptom-naming free-text block that would satisfy this requirement. A conspicuous, standing disclaimer now sits under the vitamins/minerals grid instead: "Nutrient estimates are for educational tracking only, based on USDA FoodData Central data. This tool does not evaluate symptoms or diagnose medical conditions." — placed here per the compliance guidance's own instruction to make it "conspicuous... at the bottom of the table."
- **`PlannerDayForecast.tsx`** — same `NutrientGauge` prop update, plus the same disclaimer added for consistency (it renders the identical micronutrient-grid pattern; the compliance requirement isn't specific to the Tracker screen, it's specific to the UI pattern of a live nutrient gauge).
- **`engine/symptomCorrelation.ts`** — `buildSymptomCorrelationNote` deleted outright (not deprecated/left unused), along with its now-orphaned `decapitalize` helper. `evaluateSymptomCorrelations` and `groupByNutrient` are untouched.
- **`engine/micronutrients.ts`'s `mergeSymptomCorrelationsIntoGrid`** — kept, per an explicit owner decision (this still delivers real nutritional value: a symptom-correlated nutrient can still cause a new row to appear in the grid, e.g. Zinc, that the fixed 4-nutrient grid wouldn't otherwise show). Only the symptom-attribution — it used to tag the resulting item with `relatedSymptomNames` — was removed. Simplified in the same pass: since tagging an *existing* fixed-4 row no longer does anything (nothing reads the tag), that branch collapsed into a plain "don't duplicate a nutrient already in the grid" filter.
- **`types.ts`** — `MicronutrientGridItem.relatedSymptoms` field removed entirely (dead once nothing renders it) rather than left unused.

Covered by `nutrientStructureFunctionCaptions.test.ts` (every reference-value nutrient has a caption; none contains forbidden symptom/diagnosis/disease/treatment language), updated `symptomCorrelationGridMerge.test.ts` (row-merge behavior unchanged, `relatedSymptoms` gone), updated `TrackerScreen.test.tsx` (asserts the real structure/function caption renders, the symptom name and old "Symptom notes" box do not, and the disclaimer is always present), and a full-suite regression pass (575 tests).

## Phase 10 notes

The Settings AC ("condition/symptom edits and basic app preferences") was
already fully satisfied going into this phase — Phase 2 built all of that.
The real new work is the other two ACs: a local data export and an
HSA/FSA Letter of Medical Necessity template.

**Decisions confirmed 2026-07-21** (owner asked when ambiguous, per the standing directive):
- **Export scope:** all local data — conditions, symptoms, food/notification preferences, and the *full* tracker history (`data/foodLog.ts`'s new `getAllFoodLogEntries`, unbounded, not the Tracker's own rolling-week window) — rather than just the 3 things the acceptance criterion literally names. A backup that silently dropped preferences wouldn't actually restore a user's full setup, defeating the point of a backup.
- **HSA/FSA content:** a Letter of Medical Necessity template only, not a superbill. This app performs no billable medical procedures and issues no CPT/ICD-10 codes, so a superbill (an itemized procedure-coded receipt) doesn't map onto anything real here — an LMN (a letter the user's *own* treating provider reviews, completes, and signs) is the piece that actually fits what this app can honestly attest to. `content/hsaFsaLetterTemplate.ts`'s `buildHsaFsaLetterText` is Claude Code's draft, not owner- or attorney-supplied — same "first draft, needs real review before this is final" status as `condition-rules.json` and the Bedrock Guardrail wording. The template deliberately has no patient-name field: this app collects no PII anywhere (fully anonymous, local-only, no accounts), so that blank stays literal for the user to fill in by hand rather than inventing a field the app has no data for.
- **Delivery:** both the export and the LMN leave the device via the native share sheet (`expo-sharing` + the new `File`/`Paths` class-based API in `expo-file-system` — SDK 57's current API, verified against the exact versioned docs per this repo's own "Expo HAS CHANGED" directive; the old `FileSystem.writeAsStringAsync`-style API is deprecated in this SDK version). No PDF generation, no new rendering dependency — plain JSON for the export, plain text for the letter.

**Two different delivery postures, deliberately:** the data export goes straight to the share sheet with no preview screen — it's the user's own data going to their own storage/apps (Files, AirDrop, email to self), nothing to review before sending. The LMN, by contrast, is shown as full readable text in-app (`HsaFsaLetterScreen`) with the disclaimer positioned directly above the letter, *before* the user can share it — since this document is meant for a third party (their doctor), seeing exactly what will be shared matters more here than it does for the export.

**Native module addition, rebuild needed before on-device testing:** `expo-sharing` registered a config plugin in `app.json` (confirmed via the same install step used for every other native Expo package this session) — same class of change as `expo-crypto` back in Phase 6, which needed a full `expo prebuild`/pod-install rebuild cycle before it worked on a real simulator. This hasn't been rebuilt/tested on-device yet as of this phase's completion; do that before relying on the export or share buttons working in a live build.

## Phase 11 notes

The design guide's §1.2 7×4 weekly planner grid, scoped as its own phase after being flagged as a real gap three separate times (Phases 1, 4, 8 — see `plans/diet-app-implementation-plan.md` "Phase 11" for the full history). Split from a single larger phase into Phase 11 (this one — grid, suggestion sheet, favoriting) and Phase 12 (rapid-fire mode, shopping list) at the owner's request, along the actual dependency line: Phase 12's two features are both accelerants/derivatives that only make sense once this phase's grid, `planned_meals` table, and suggestion engine already exist.

**New schema (v4):** `planned_meals` (one row per filled `(planned_date, meal_slot)` cell, upsert semantics — re-planning a slot overwrites it rather than stacking history, since a plan is current-state, not a log like `food_log`) and `favorite_recipes` (a plain toggle, `recipe_id` + `created_at` only).

**Layout call, not asked about individually:** the design guide's "7×4 grid" doesn't dictate on-screen mechanics, and a literal 28-cell table doesn't fit a phone width usefully. `PlannerScreen` presents as a horizontal day-strip (7 chips, same visual language as Tracker's Day/Week segmented control) over a vertical list of the selected day's 4 meal slots — all 28 `(date, slot)` cells still exist and are addressable, just not all visible at once.

**The suggestion sheet (`PlannerSuggestionSheetScreen`) is a root-level modal, not a real bottom sheet** — this app has no bottom-sheet library (`@gorhom/bottom-sheet`/reanimated/gesture-handler aren't installed), so it reuses the exact modal-presentation pattern Phase 8 already established for `MealSuggestionChatScreen`. Unlike that screen's free-text chat, this one auto-runs on mount with a synthesized query ("Suggest something for breakfast.") — the design guide's own framing is "tap a slot, suggestions appear," no typing step for the per-slot flow.

**Reused Phase 8's engine, extended in two small ways:** `engine/mealSuggestionFilter.ts`'s `filterCandidateRecipes` gained an optional `mealType` param — hard-filters to the tapped slot's own meal type before candidates ever reach the LLM (Cookbook's free-text "ask for a suggestion" passes `undefined`, keeping its original all-meal-types behavior unchanged). A new `rankFavoritesFirst` (stable sort, favorited candidates first) implements the design guide's §1.4 "you've saved this before" signal in both suggestion flows — a sort-priority boost only, no ranking model, per the design guide's own "no ML required for MVP" line.

**"Search directly" reuses the existing `RecipeListScreen`** rather than a second search UI — the sheet's Search tab deep-navigates into `Main -> Cookbook -> RecipeList` with an optional `pickMode: { plannedDate, mealSlot }` param; when set, selecting a recipe fills that slot and returns to `Main -> Planner` instead of opening Recipe Detail. Flagged as an open follow-up in the plan doc: this means a real tab switch (Planner -> Cookbook -> back to Planner) rather than staying within the modal the whole time — functionally correct, just a slightly different feel from the sheet's other two in-place tabs. Worth revisiting only if it reads as jarring once actually used.

**Favoriting is one shared `FavoriteToggle` component** (a plain Unicode heart glyph, ♡/♥ — no icon library anywhere else in this app either), added to every existing recipe-card surface: Recipe Detail, Recipe List, Meal Suggestion Chat's result cards, and the new Planner sheet. `CookbookScreen` was rewritten from its Phase 4 placeholder ("Saved recipes land once favoriting is built") to list real favorited recipes, with "Browse recipes"/"Ask for a suggestion" kept as secondary entry points.

**Bonus fix, found while touching these screens:** `MealSuggestionChatScreen`'s result cards had the exact same bare-colored-status-text-on-light-background contrast bug just fixed on Recipe Detail in the prior session (STATUS_COLOR text with no tinted pill wrapper, ~2.9:1 against its `#F1F5F1` card). Fixed the same way here (and in the two new Planner screens) rather than shipping a third instance of a bug already known to be a problem.

## Phase 12 notes

The two accelerants Phase 11 split off — "Plan my week" rapid-fire mode and "Generate shopping list" — both layered on Phase 11's already-working grid, `planned_meals` table, and suggestion engine (see `plans/diet-app-implementation-plan.md` "Phase 12" for the original spec, and its note on splitting from a single larger Phase 11). Several of this phase's decisions diverge from that original spec's own "engineering-judgment" defaults, per the owner's explicit direction gathered when this phase was actually scoped for implementation (2026-07-22) — called out individually below rather than silently overriding the doc.

**No LLM/Bedrock anywhere in this phase, by explicit owner decision — a departure from the original spec's assumption.** The implementation plan's own Phase 12 section already argued against free-text-parsing `Recipe.ingredients` via LLM (citing Phase 5's "no free-text nutrient guessing" and Phase 6's real-data-only precedent) and settled on a structured shape instead — that part shipped as spec'd. What's new: rapid-fire mode was originally scoped to reuse `RealMealSuggestionProvider` per empty slot (an LLM call per slot, same as the per-slot sheet). The owner asked instead for a fully deterministic picker — zero Bedrock calls, zero marginal AWS cost — reusing only the existing condition-fit filter and favorited-first sort. The per-slot sheet (`PlannerSuggestionSheetScreen`, Phase 11) remains the only path to LLM-narrated suggestions.

**`Recipe.ingredients` restructured from free-text `string[]` to `{ name, quantity, unit, category: GroceryCategory }[]`** (`providers/RecipeProvider.ts`), all 15 seed recipes re-authored (`providers/mock/recipes.ts`). Most lines split cleanly (`"2 salmon fillets (150g each)"` → `{ name: 'salmon fillet', quantity: 2, unit: 'whole', category: 'protein' }`, parenthetical weight dropped — no field for a secondary unit conversion). 17 lines across 8 recipes had no quantity in the original free text at all (e.g. `"chili spices"`, `"fresh basil"`, `"lime"`) — the owner explicitly signed off on resolving these by engineering judgment sized to each recipe's own serving count ("low risk, low impact... just pick one"), rather than a line-by-line review; same for the one ingredient whose grocery category itself was ambiguous (`"icing glaze"`, filed under `other`). Two call sites updated for the new shape: `RecipeDetailScreen`'s ingredient list rendering, and `engine/mealSuggestionFilter.ts`'s disliked-ingredient substring check (now matches on `ingredient.name`).

**Rapid-fire mode's ranking (`engine/rapidFireRanking.ts`) is a Smooth Weighted Round-Robin picker with fatigue-adjusted weights, not the original spec's "surface only the single top-ranked candidate."** Two owner concerns drove this past a naive "always pick #1": first, always offering the literal top-ranked candidate for every same-meal-type slot in a week would offer the identical recipe repeatedly; second, even a proper round-robin would let a favorited/top-ranked recipe dominate run after run across multiple weeks (favorites never lose their rank). The fix has two layers — `computeFatigueAdjustedWeights` divides each candidate's rank-derived base weight by `(1 + recentUsageCount)`, where recent usage comes from a real 21-day `planned_meals` lookback (`getPlannedMealsSince`/`getFatigueLookbackStartDate` in `data/plannedMeals.ts`) — a recipe used 3 times recently gets a quarter its normal weight, never fully excluded. `SmoothWeightedRoundRobin` then picks deterministically from those weights (same core algorithm nginx uses for weighted load balancing), with one addition beyond the textbook version: the immediately-previous winner is always excluded from re-selection when 2+ candidates exist, since the plain algorithm can still repeat a candidate at the seam between two perfectly-periodic weight cycles (caught by a property test asserting "no consecutive repeats across 30 calls," which failed against the unmodified textbook algorithm before this fix). One instance of the picker exists per meal type, scoped to a single "Plan my week" run — state is never persisted, so long-term variety comes entirely from the fatigue weights, not from carrying round-robin state across runs.

**Shopping-list aggregation (`engine/shoppingList.ts`) is pure/synchronous**, same reasoning as `mealSuggestionFilter.ts` — `buildShoppingList` sums ingredients by `name`+`unit` (via `shoppingListItemKey`, normalized lowercase/trimmed) across every filled slot in the visible week, groups by a fixed 8-category order (Produce, Protein, Dairy, Pantry, Frozen, Bakery, Condiments & Spices, Other), and omits empty categories. Two different units of the same-named ingredient deliberately stay as separate line items rather than being unit-converted and merged (e.g. "1 tbsp olive oil" and "2 tsp olive oil" from two different recipes render as two lines) — no unit-conversion table exists or was asked for.

**Shopping-list checkboxes persist locally, cleared only by an explicit "Clear checked items" button — never automatically.** New schema (v5): `shopping_list_checks`, presence-based like `favorite_recipes` (a row means checked, no boolean column), keyed by `item_key` (not by recipe or date, since the list is one working list for the visible week). The owner's reasoning: the rolling week shifts forward one day at a time, so silently clearing checks on regenerate or refocus could wipe progress mid-shopping-trip; putting the "this trip is done" decision in the user's hands avoids inventing that judgment call.

**`ShoppingListScreen` is a regular pushed screen, not a modal** — unlike `PlanMyWeekScreen` (a root-level modal, same tier as `PlannerSuggestionSheet`, since it's the same kind of quick in-and-out flow just batched). Checking items off while actually shopping is a longer-dwell interaction, not a quick accept/dismiss action, so it gets its own back-navigable screen instead.

**Two new CTAs on `PlannerScreen`**, in a row below the day-strip and above the empty-week banner: "Plan my week" (always visible, primary filled button) and "Shopping list" (gated on `entriesByKey.size > 0` — any slot filled anywhere in the visible week, not just the selected day — outline/accent button matching `CookbookScreen`'s `optionCard` treatment). Both read from the same whole-week `entriesByKey` map `PlannerScreen` already loads for its own grid, no new data fetch.

## MyPlate ingestion notes

The recipe corpus (`SEED_RECIPES`, 15 hand-authored) is now supplemented with ~1,072 real recipes ingested from `myplate.food` — the app's real screens use `providers/mock/allRecipes.ts`'s `ALL_RECIPES = [...SEED_RECIPES, ...INGESTED_RECIPES]`, not `SEED_RECIPES` alone. This directly answers the PRD's §4 "MyPlate Kitchen/Nutrition.gov bulk-access terms unconfirmed" open risk, though not quite the way that risk was originally framed — see provenance below.

**Provenance.** `myplate.gov` (USDA's official site) was retired January 7, 2026. `myplate.food` is an independent, unofficial third party (Reindex Ventures LLC — confirmed via the site's own Organization JSON-LD) that preserved USDA's 1,072 MyPlate Kitchen recipes afterward. Each recipe page's own schema.org Recipe JSON-LD carries `"license": "https://creativecommons.org/publicdomain/mark/1.0/"` and `"isBasedOn"` pointing back to the original `myplate.gov` URL — an explicit public-domain mark, not just an inference. `robots.txt` explicitly allows crawling (including `ClaudeBot`/`anthropic-ai` by name). Accepted residual risk, not mitigated further: the host itself is independent with no SLA or guaranteed longevity — mitigated the same way the USDA nutrient snapshot is, by ingesting once into a bundled artifact rather than depending on the source staying up at runtime.

**Source data, once resolved.** No confirmed public JSON API existed (two guessed endpoint paths 404'd), but every recipe page embeds two clean, structured JSON blocks server-side: a `<script id="recipe-data">` blob (ingredients as `{text, note}`, a fully-typed `nutrition[]` array keyed by stable names like `total_calories`/`vitamin_b12`, servings/yield) and a schema.org `Recipe` JSON-LD block (`recipeCategory`, `recipeInstructions[].text`, license, source URL). `app/scripts/ingestMyPlateRecipes.ts` extracts both directly — no HTML/DOM parsing library needed, no fragile CSS-selector scraping.

**Data mapping (`providers/mock/myPlateIngestion.ts`).** `buildNutrientProfileFromMyPlate` maps MyPlate's `nutrition[].key` onto `NutrientProfile` fields via `myPlateNutrientMap.ts` — the mapping turned out to cover almost every field this app needs directly (including a full vitamin/mineral panel, not just an FDA-label subset), with omega-3 summed from three separate EPA/DHA/ALA entries same as the USDA snapshot builder does. `transFatG`/`biotinMcg` aren't in MyPlate's data at all and default to 0, same posture as the USDA pipeline's biotin omission. `inferBooleanIngredientFlags` ports the same dye/preservative/alcohol keyword lists `backend/src/services/ingredientFlags.ts` uses (duplicated, not cross-imported — `app`/`backend` are separate workspaces with no existing dependency between them).

**Fields MyPlate provides natively vs. inferred:**
- `mealType`, `dietaryPatterns`, `allergens`, `timeBand`, `equipment` — **none of these exist in MyPlate's data at all.** All five are inferred heuristically:
  - `mealType`: from the JSON-LD `recipeCategory` (observed values include "Main dish", "Salad", "Soup", "Bread" — no exhaustive list was enumerated before the real ingestion ran), backstopped by a title-keyword check for breakfast; unrecognized categories default to `dinner`. Real run distribution: 439 dinner / 432 lunch / 122 snack / 79 breakfast across 1,072 recipes — not degenerate, but approximate by construction.
  - `dietaryPatterns`/`allergens`: **owner-confirmed (2026-07-22) to be trusted at the same level as the 15 hand-authored recipes** for `mealSuggestionFilter.ts`'s hard-exclude logic — no separate gating tier for the ingested corpus. Keyword-heuristic inference (same style as `ingredientFlags.ts`), with the explicitly accepted tradeoff that a missed keyword (an uncommon ingredient name not in the list) could let a real allergen through undetected. Keep the keyword lists easy to extend as gaps are found in real use, same posture that file already documents.
  - `timeBand`/`equipment`: rougher heuristic (instruction step count, cooking-verb keyword scan) — acceptable because `mealSuggestionFilter.ts` never hard-excludes on either, only passes them to the LLM as soft context.
- Everything else (`name`, `description`, `servings`, `instructions`, `ingredients`, full nutrition) comes directly from MyPlate's own structured data, not inferred.

**Ingredient-line parsing.** `parseIngredientLine` splits `"1 can (10.75 ounces) reduced-sodium cream of chicken soup"`-style lines into `{name, quantity, unit, category}` via a leading-quantity regex (handles integers, simple fractions, mixed numbers) plus a unit-word lookup, dropping parenthetical descriptors — same "no secondary unit conversion field" precedent Phase 12 established. A line with no recognizable leading quantity keeps the full original text as `name` with `quantity: 1, unit: 'item'` rather than being dropped. Grocery-category inference is a first-match keyword scan (`CATEGORY_KEYWORDS`) — a known, accepted limitation: e.g. "cream of chicken soup" lands on `protein` (via "chicken") rather than the arguably-more-intuitive `pantry`, since category lists are checked in a fixed order and the scan doesn't understand compound-food semantics.

**Regenerating the corpus.** `npm run ingest:myplate --workspace app` (optionally `-- --limit N` for a quick sample) re-fetches all 1,072 pages and regenerates `providers/mock/ingestedRecipes.ts` in full — a generated file, not hand-edited, same "build artifact" posture as the USDA nutrient `.sqlite` snapshot. No scheduled/automated refresh; re-run by hand if `myplate.food`'s content changes.

**Test-suite impact.** `SeedRecipeProvider`'s constructor already accepted an injectable `Recipe[]` array before this change, so no new provider class was needed — the 11 real screens that previously did `new SeedRecipeProvider()` now do `new SeedRecipeProvider(ALL_RECIPES)`, while `SeedRecipeProvider`'s own default parameter (and every test that constructs it with no args, or imports `SEED_RECIPES` directly) is untouched. Two screen-level tests (`PlanMyWeekScreen.test.tsx`'s "no snack candidates" case, `MealSuggestionChatScreen.test.tsx`'s "no candidates match preferences" case) depended on the *old, small* corpus's exact composition rather than on `SeedRecipeProvider`'s default — both now `jest.mock` the `allRecipes` module back down to `SEED_RECIPES` for just those two files, preserving the original deterministic scenarios instead of trying to construct an equivalent "zero candidates" case against a 1,087-recipe corpus.

## Health Data Consent notes

Washington's My Health My Data Act (MHMDA) and Nevada SB 370 both require explicit, separate consent before collecting consumer health data — a bundled Terms of Service/Privacy Policy checkbox doesn't satisfy either statute. The PRD's §4 "Security & Privacy" section had already flagged MHMDA in principle, but no product requirement ever came of it: the Conditions and Symptoms screens collected condition/symptom data with no consent step at all.

**`HealthDataConsentGate`** (`domains/onboarding/components/HealthDataConsentGate.tsx`) wraps `ConditionPicker` and `SymptomChecklist` — not a dedicated onboarding wizard step. Both components are already reused as-is by `OnboardingStack` (first visit) and `SettingsStack` (post-onboarding editing); wrapping the components themselves, rather than adding a step only `OnboardingStack` would show, means both navigators enforce the same gate for free, with nothing to keep in sync between them. The gate checks `health_data_consent` on every mount: not granted (or revoked) renders `HealthDataConsentForm` in place of the real screen; granted renders the children.

**`HealthDataConsentForm`'s copy and layout are owner-specified verbatim** (2026-07-24 follow-up, after the gate itself was already built): title "Health Information Privacy," a plain-language what-we-collect/where-it-stays/who-sees-it bullet list, and two equally-weighted buttons — "I Consent" / "I Do Not Consent" — rather than the original checkbox-then-submit pattern. Neither button is pre-selected or visually favored, per the owner's explicit "and it can't be pre-checked." "I Do Not Consent" only sets local UI state (a brief acknowledgement, no schema write) — MHMDA requires not collecting data without consent, not logging refusals — and the user can still tap "I Consent" afterward.

**Owner decisions (2026-07-24), all explicit, none assumed:**
- **One shared gate, not two.** A single consent grant covers both Conditions and Symptoms (both are "consumer health data" under MHMDA) rather than a separate prompt per screen — avoids a repetitive second interstitial in the same onboarding session.
- **Declining blocks outright — from ever seeing condition/symptom data, not from finishing onboarding.** No bypass of `HealthDataConsentGate` itself in either direction: `children` (the real `ConditionPicker`/`SymptomChecklist`) is never revealed without a grant, full stop. **Revised 2026-07-24** — the original version of this bullet said declining also dead-ended the onboarding *wizard*, with no way to proceed past the gate at all. The owner asked for that to change: see "Decline-skip notes" below.
- **Every entry point re-checks, not just onboarding's first visit.** A user who reaches Conditions/Symptoms from Settings without ever having consented (or after revoking) sees the gate again — "must first collect consent prior to allowing editing or adding," per the owner's own words.
- **Revoke keeps existing data stored, but stops it from being used.** `HealthDataConsentScreen` (new Settings screen, linked from `SettingsScreen`) lets the user view grant status and revoke. Revoking flips `granted` to false — re-locking both screens behind the gate — but does **not** delete `user_conditions`/`user_symptoms` rows, since they were lawfully collected under a consent that was valid at the time and re-granting should instantly restore them rather than making the user re-enter everything. **Corrected 2026-07-29** (see "Revoke consent-gating notes" below): condition-aware calculations elsewhere do *not* keep reading that retained data while consent is revoked — this line originally claimed they did, which was true of the initial implementation but was a real gap the owner caught. No confirmation dialog before revoking, matching this codebase's existing convention for reversible, un-confirmed actions (e.g. ShoppingListScreen's "Clear checked items").

**New schema (v9): `health_data_consent`** — a singleton row, same pattern as `notification_preferences`. `granted` (boolean) toggles on grant/revoke; `consent_version` records which version of `HealthDataConsentForm`'s copy was agreed to (bump the constant in `data/healthDataConsent.ts` if the copy materially changes, so a past grant can be told apart from consent to newer wording); `granted_at` is set only on an actual grant and left untouched by a revoke, so it survives as a true "last granted" timestamp independent of WatermelonDB's own `updated_at` bookkeeping.

Also folded into the Phase 10 local data export (`exportData.ts`'s `LocalDataExport.healthDataConsent`) for a complete backup, and covered by `healthDataConsent.test.ts` (data layer), `HealthDataConsentForm.test.tsx`/`HealthDataConsentGate.test.tsx`/`HealthDataConsentScreen.test.tsx` (component-level), and one `RootNavigator.test.tsx` integration test proving the gate is actually wired into `SettingsStack`'s Conditions route end-to-end.

## Revoke consent-gating notes

**The question.** The owner couldn't visually inspect the on-device SQLite data and asked directly: "can you verify that a 'revoke consent' resets the stored data correctly?" Tracing `revokeHealthDataConsent` (`data/healthDataConsent.ts`) and every reader of `user_conditions`/`user_symptoms` confirmed: revoke only ever flips `health_data_consent.granted` to `false` — it never touches the stored rows, and (before this fix) nothing else in the codebase checked `granted` either. `getActiveConditionIds` (`data/activeConditions.ts`) — the single function every threshold calculation reads active conditions through (Tracker, Recipe Detail, Planner) — queried `user_conditions` directly with no consent check at all. So a revoke correctly re-locked the Conditions/Symptoms *editor* screens, but every calculation kept applying the retained conditions/symptoms exactly as if consent were still granted.

**The owner's correction, after seeing that traced out:** "I may have misunderstood the decision prompt... the correct behavior would be to not apply thresholds if consent is blocked. It should behave as if no conditions or symptoms were set." Keeping the rows themselves was always intentional (a convenience — re-granting consent should restore prior selections instantly rather than making the user re-enter them), but *using* retained-but-consent-revoked data in calculations was not; that was a gap in the original implementation, not a deliberate choice.

**The fix: gate the calculation read path, not the storage.** `getActiveConditionIds` now checks `getHealthDataConsentStatus` first and returns `[]` whenever consent isn't currently granted — never granted, or granted then revoked — regardless of what's actually in `user_conditions`. New sibling function `getActiveSymptomIds` (`data/activeSymptoms.ts`) does the same for symptoms, consent-gated the same way, and `TrackerScreen.tsx` (the only place logged symptoms feed a calculation — symptom-nutrient correlation highlighting and red-flag routing) now calls it instead of reading `getUserSymptomEntries` directly.

**Deliberately *not* a blanket gate on every symptom/condition reader**, since two other call sites need the real stored data regardless of consent state, by design:
- `getUserConditionSelections`/`getUserSymptomEntries` (the raw readers) are unchanged — `ConditionPicker`/`SymptomChecklist` (the editors) call these directly to show current selections, and both are already unreachable without consent via `HealthDataConsentGate`; gating the raw reader itself would show an empty picker immediately after re-granting consent, instead of restoring prior selections.
- `OnboardingSummaryScreen`'s recap and `exportData.ts`'s local backup also read the raw functions — a summary confirming what was entered, and a full data export, both need the real data regardless of the current consent toggle, since neither is a threshold calculation.

So the gate sits at exactly one layer: the read path calculations actually use, not the storage layer or the review/export surfaces.

**Verified with real, unmocked tests** — not mocked-away integration tests, since `RootNavigator.test.tsx` fully auto-mocks `data/activeConditions` for navigation-wiring tests and wouldn't exercise the real gating logic at all. `activeConditions.test.ts` and the new `activeSymptoms.test.ts` both use a genuine in-memory WatermelonDB (`createDatabase()`) with real `grantHealthDataConsent`/`revokeHealthDataConsent` calls — the same level `onboardingStatus.test.ts` already tests `hasCompletedOnboarding` at. Each covers: never-granted with real stored rows present (returns empty), granted (returns the real data), and grant → revoke → grant again (empty during revoke, rows fully intact and restored once re-granted). `onboardingStatus.test.ts` also gained a case confirming `hasCompletedOnboarding` doesn't count a selected-but-unconsented condition — a state the real UI can never reach (`ConditionPicker`'s save button always sits behind the gate) but the function itself must not rely on that alone.

## Welcome screen / consent copy accuracy notes

**Fixed 2026-07-29 — "never leaves your device...entirely offline" was no longer true (owner-caught).** The owner asked to remove "entirely offline" from `WelcomeScreen.tsx`'s step-2 copy and flagged that "your health data never leaves the device" might also be misleading now, "since we do send threshold data inferred by preferences." Traced the actual data flow to confirm and scope the fix precisely: `TrackerScreen.tsx` unconditionally calls `RealExplanationProvider.explain({ kind: 'tracker_recap', ... })` any time a user with an active condition views the Tracker, to generate the plain-language recap — automatic-on-view, not an opt-in feature or edge case. The request body (`GroundedFact[]`, built by `engine/explanationFacts.ts`'s `buildConditionFacts`) includes each active condition's real name (e.g. `"Hypertension (High Blood Pressure) — Sodium"`) plus a derived status/value sentence. So for essentially any real user with a condition selected, the Welcome screen's "never transmitted" claim was false during normal use, not just in some unusual case.

While tracing this, the identical stale claim turned up in a second, higher-stakes spot: `HealthDataConsentForm.tsx` — the actual MHMDA/Nevada SB 370 legal consent disclosure (see "Health Data Consent notes" above) — said "Who sees it: No one. We never transmit or sell it." about the user's selected condition/symptom names. Presented to the owner as an in-scope-or-not question (AskUserQuestion); the owner chose to fix both together rather than leave the higher-stakes one for later.

**Both rewrites are modeled on already-accurate language, not invented fresh.** The public website (`website/index.html:145`, committed the day before this fix) already states this correctly: *"Your medical history and tracking history are never sold. A minimal, de-identified set of facts — never your name, since Convita never collects one — is sent only when you view an AI-generated explanation, so the app can put your results into plain language."* `WelcomeScreen.tsx` step 2 and `HealthDataConsentForm.tsx`'s "Who sees it" bullet were both rewritten to match that framing, so all three surfaces (website, Welcome screen, consent form) now agree. `HealthDataConsentForm.tsx`'s other two bullets ("What we collect" / "Where it stays: Locked strictly on this device") were left untouched — the *persisted* `user_conditions`/`user_symptoms` record genuinely never leaves the device; only a per-request derived fact does, for the recap feature specifically, which is exactly what the corrected bullet now discloses.

**`HEALTH_DATA_CONSENT_VERSION` bumped from `'1'` to `'2'`** (`data/healthDataConsent.ts`) — per that constant's own stated purpose ("bump when the consent copy... materially changes, so a past grant can be distinguished from consent to newer wording"). A grant recorded under version `'1'` agreed to a materially different — and inaccurate — data-sharing claim than what's now shown; the version field exists precisely so that distinction survives as a real record, not just implicitly. No other code path compares this value (it's a compliance/audit receipt, not an active re-consent gate), so the bump has no behavioral effect beyond what new grants record.

No other screen makes this claim — checked `FaqScreen.tsx`, `SettingsScreen.tsx`, and `HealthDataConsentScreen.tsx` (the Settings-side consent-status screen already uses safer "stays on your device" phrasing with no "never transmitted" claim, so it was left alone).

Covered by a new regression test in `HealthDataConsentForm.test.tsx` asserting the corrected "Who sees it" text and that the old "We never transmit or sell it" string no longer appears. `WelcomeScreen.tsx` has no dedicated test file (`RootNavigator.test.tsx` only asserts on structural elements — the "Convita" accessibility label and the "Continue"/"Get started" button labels — never the body paragraph text), so no test changes were needed there.

## Decline-skip notes

The owner reviewed the built onboarding flow and asked a direct question: "when tapping I Do Not Consent, it should advance to food preferences and skip Conditions and Symptoms — is the gate all the preferences, or just those two?" Answer confirmed from the code, not memory: the gate has only ever wrapped Conditions and Symptoms — Food Preferences, Notification Preferences, and Summary were never gated, since neither collects "consumer health data" under MHMDA.

**`onDecline`, a new optional prop threaded through `HealthDataConsentForm` -> `HealthDataConsentGate`.** Tapping "I Do Not Consent" always sets the local declined-notice state (unchanged); it now *also* calls `onDecline` if one was provided. `OnboardingStack.tsx` wires both gates' `onDecline` to `navigation.navigate('FoodPreferences')` — declining at either Conditions or Symptoms lands on Food Preferences directly, since neither remaining gated screen has anything left to collect once consent is declined. `SettingsStack.tsx` deliberately does not wire `onDecline` — Settings isn't a linear wizard with a "next step" to skip to, so declining there still just leaves the user on the gate, showing the notice, same as before. This is an additive change, not a loosening of the gate itself: `HealthDataConsentGate`'s own contract (`children` never rendered without a real grant) is completely unchanged — `onDecline` only lets a caller navigate *around* the gate, never through it.

**A real consequence the owner was walked through before implementing, not left to discover later:** `hasCompletedOnboarding` was originally defined as "at least one active condition selected." A user who declines and skips straight through would finish onboarding with zero conditions — meaning, under the old definition, every future app launch would send them back to Welcome, forever, with no way to reach Main short of consenting and picking a condition. Confirmed with the owner (recommended option, selected): `hasCompletedOnboarding` is now `activeConditionIds.length > 0 OR an onboarding_completion row exists`. **New schema (v11): `onboarding_completion`** — a presence-based singleton (same pattern as `favorite_recipes`/`shopping_list_checks`; a row means "finished," no other columns needed). `markOnboardingFinished` (`data/onboardingStatus.ts`) is called unconditionally from `OnboardingSummaryScreen`'s Finish button — every user who reaches Summary and taps Finish gets the flag, whether or not they ever selected a condition, keeping the semantics simple ("reached Summary, tapped Finish") rather than conditional on the reason a user has zero conditions.

Covered by: `HealthDataConsentForm.test.tsx`/`HealthDataConsentGate.test.tsx` (`onDecline` fires on decline, never on consent, and is a safe no-op when omitted); `onboardingStatus.test.ts` (rewritten — `hasCompletedOnboarding`'s new OR-condition, `markOnboardingFinished`'s idempotency); and one new `RootNavigator.test.tsx` integration test that declines consent at Conditions, confirms Symptoms is never shown, walks Food Preferences -> Notifications -> Summary, taps Finish, and confirms both that Main is reached and that `markOnboardingFinished` was actually called — the full path the owner described, exercised end-to-end rather than only at the unit level.

## Summary "Edit" and stuck-"Finishing…" notes

**The report.** The owner declined consent on a first onboarding pass (zero conditions/symptoms), then used Summary's own "Edit" links to go back and add conditions and symptoms. On that second pass, Finish hung showing "Finishing…" forever, and Summary itself still read "No conditions selected yet." / "No symptoms logged." — with Cookbook also still prompting to add conditions. The owner's direct question: "Is there an error occurring in the saving process that is not transparent?"

**Two real, separate bugs, not one.** Tracing `OnboardingStack.tsx` and `OnboardingSummaryScreen.tsx` found both:

1. **The "Edit" links didn't actually return to Summary.** `ConditionPicker`/`SymptomChecklist`/`FoodPreferencesForm`'s `onComplete` callbacks were hardcoded, unconditionally, to the next screen in the *first-time linear wizard order* (Conditions -> Symptoms -> FoodPreferences -> NotificationPreferences -> Summary) — regardless of how that screen was reached. So tapping "Edit" next to Conditions from Summary didn't edit-and-return; it silently forced the user back through Symptoms, Food Preferences, and Notification Preferences again before ever reaching a new Summary — exactly the kind of "did my earlier answers even survive this?" experience the owner described. Fixed with a new `returnToSummary?: boolean` route param (`navigation/types.ts`), set only by Summary's own Edit `Pressable`s (`navigation.navigate('Conditions', { returnToSummary: true })` etc.) — each screen's `onComplete` in `OnboardingStack.tsx` now checks it and, when set, navigates straight back to `Summary` instead of continuing the chain. A normal first-time pass (no param) is completely unaffected.
2. **Summary never refetched its own data.** Its condition/symptom/preferences recap was fetched in a plain `useEffect` with an empty dependency array — mount-only. Combined with bug 1's "Edit" navigating to an *existing* stack entry rather than a fresh screen in some paths, or simply as its own independent staleness risk any time Summary is revisited without being freshly pushed, this meant the recap could keep showing whatever was true the first time Summary was ever reached, even after a real, successful save elsewhere. Fixed by switching to `useFocusEffect` (`@react-navigation/native`), so the recap refetches every time the screen regains focus, regardless of how it was reached.

**The hang itself was `handleFinish` having zero error handling** — directly confirming the owner's suspicion. `await markOnboardingFinished(database); navigation.navigate('Main');` had no `try`/`catch`: any thrown error (a write failure, a `navigate` throw, anything) left `finishing` stuck `true` forever, showing a permanently-disabled "Finishing…" button with no error, no log the owner could see in the UI, nothing. Fixed with a `try`/`catch` that resets `finishing` to `false` and shows a real, re-triable error message ("Something went wrong finishing setup. Please try again.") on failure, so a future failure is visible and recoverable instead of silently hanging.

Covered by two new `RootNavigator.test.tsx` integration tests: one drives the full decline -> reach Summary -> Edit Conditions -> consent -> select a condition -> save path and asserts the app lands back on Summary (not Symptoms) showing the newly-selected condition, not the stale "No conditions selected yet."; the other mocks `markOnboardingFinished` to reject once and asserts the error text appears, the button reverts to "Finish" (never stuck on "Finishing…"), Main is never silently reached, and a second tap succeeds once the underlying write does.

## Condition Education notes

A distinct FDA requirement from Health Data Consent above, and solved with a separate mechanism: Health Data Consent gates *whether* the app may collect condition/symptom data at all; this feature governs *transparency* once collection is allowed — the app's FDA non-device-exemption framing (PRD §4) requires that any dashboard number computed on the user's behalf be explainable, not opaque. Concretely (owner's exact spec, 2026-07-24): the moment a condition is selected, show a modal naming exactly which dashboard target changes, to what value, and citing the real government/clinical source — plus a standing "educational baseline, not a physician's prescription" disclaimer.

**Sourced live from `content/condition-rules.json`, never separately authored.** `engine/conditionEducation.ts`'s `getConditionEducationContent(conditionId)` is a pure function that reads the exact same rules `engine/evaluator.ts` evaluates food/recipe profiles against — condition-rules.json already carried a `source` citation and (where relevant) a `note` caveat per rule from Phase 3, so no new content authoring was needed. This was a deliberate accuracy choice, not just convenience: the owner's mockup for this feature used an illustrative "1,500 mg" sodium figure for hypertension, but this app's actual configured `hypertension_sodium_ceiling` rule is 2,300mg (the general AHA adult ceiling, not AHA's stricter hypertension-specific figure — that provisional-pending-RD-review number is a separate decision from this feature). The owner's own follow-up instruction ("use actual condition name and actual sources") confirmed the right call: derive every number and citation from the real rule the evaluator actually uses, so this disclosure can never drift from real app behavior. If the hypertension ceiling itself should change to a different value, that's a `condition-rules.json` content decision — this feature would then automatically disclose whatever the real value is.

**Only `ceiling`/`floor` rules produce a disclosure — `flag` and `requires_data` rules are excluded.** A ceiling/floor rule sets an actual numeric "Target Daily X" dashboard value; a flag rule (e.g. NAFLD's alcohol-avoidance flag, ADHD's artificial-dye caution) changes fit/caution/conflict output but isn't a *number* changing, and `requires_data` rules (e.g. diabetes's carb-consistency pattern) aren't evaluated at all yet. Since the owner's spec was specifically "why the numbers are changing," neither type has anything to disclose here.

**Multi-rule conditions show every threshold, not just one.** The owner's mockup showed hypertension (which has exactly one ceiling rule) as a single-sentence example; conditions with multiple ceiling/floor rules (CKD: sodium/potassium/phosphorus; hyperlipidemia: saturated fat/trans fat ceilings plus a fiber floor) list every one, each with its own "Target Daily X" line and its own "Source:" citation — cherry-picking just one number for a multi-rule condition would be an incomplete disclosure, arguably worse than none for a transparency requirement. A rule's `note` field (e.g. CKD potassium's caveat that it's a general reference value, not a substitute for a limit set by a kidney doctor or dietitian) is shown as a smaller caveat line directly under its source when present, verbatim, never synthesized here — **but see "Content citation notes" below: verbatim display means the source content itself has to be written for that audience**, which an early version of this content wasn't.

**Fires only on selection, never on deselection — `ConditionPicker.tsx`'s `addCondition` and `swapIn` (the incoming condition only) are the only two call sites that open the modal; `removeCondition` and entering the cap-of-5 deprioritize prompt never do**, since nothing has actually been selected yet in the latter case. A plain conditionally-rendered overlay `View`, not React Native's `Modal` component (matches this codebase's zero prior native-Modal usage) — explicit "Got it" dismiss only, no tap-outside, no auto-dismiss timer, since regulatory disclosure content shouldn't disappear before being read. Because `ConditionPicker` is the exact same component `OnboardingStack` and `SettingsStack` both mount (see "Onboarding notes" above), this behavior is identical in both places without any navigator-level wiring.

Covered by `conditionEducation.test.ts` (data-derivation correctness against the real rules, including the multi-rule/note/unit-inference cases), `ConditionEducationModal.test.tsx` (presentational), and `ConditionPicker.test.tsx`'s dedicated "FDA SaMD educational-transparency modal" describe block (fires on select, not on deselect, not on merely entering the deprioritize prompt, and correctly targets the newly-selected condition on a swap-in).

**Extended to Symptoms (2026-07-24), per the owner's explicit follow-up** ("do the same for each of the symptoms, since they fall under the same guidelines for compliance... explaining how the math is done without asserting any diagnosis or treatment"). `SymptomEducationModal` + `engine/symptomEducation.ts`'s `getSymptomEducationContent(symptomId)` mirror the condition feature's architecture, with one substantive difference forced by how symptom correlation actually works:

- **Sourced from `content/nutrient-reference-values.json`, not `condition-rules.json`.** `engine/symptomCorrelation.ts`'s own disclaimer is explicit that symptom correlation "isn't condition-gated" — it always checks tracked intake against the general-population DRI reference, regardless of active conditions. So unlike a condition selection (which really does add a new ceiling/floor rule the evaluator applies), logging a symptom **never changes any dashboard number**. It only changes whether an already-computed general-reference row gets highlighted as symptom-related in the Tracker if intake trends low. Getting this distinction right in the copy mattered: the modal says "General Daily Fiber target: 28 g" and "adds the nutrient(s) below to your Tracker's watchlist," never "adjusts your dashboard target" (the condition modal's phrasing) — that would misstate what actually happens.
- **Evidence-strength hedging per rule, reusing the app's own established pattern.** `content/symptom-nutrient-mapping.json` tags each symptom-nutrient pair with its own `evidenceStrength` (a symptom can mix tiers — hair thinning is "strong" for iron/protein but "moderate" for zinc/biotin). The modal's association sentence hedges accordingly: strong → "X is commonly associated with this symptom," moderate → "has a moderate-evidence association," weak → "Some evidence associates X..." — the same hedging philosophy the Tracker's own (since-removed, see "Nutrient caption notes" above) correlation note originally used, reused here for consistency rather than inventing a second wording scheme.
- **Never asserts causation, per PRD Story 6.** The standing disclaimer ("This is an educational correlation, not a diagnosis. It doesn't confirm what's causing your symptom — persistent or severe symptoms are worth discussing with a healthcare provider") reuses this app's established clinician-referral language rather than introducing new copy, and the whole modal is worded as an association the app will watch for, never a claim about what's causing the symptom. Unlike the Tracker's own since-removed correlation note (see "Nutrient caption notes" above), this modal never pairs a symptom with the user's *live* tracked data — only the general reference value at the moment of logging — which is why it wasn't in scope for that same fix.
- **`requiresData` entries (e.g. "B Vitamins (general)" for mood changes, "Fluids" for chronic constipation) are excluded** — same reasoning as condition `requires_data` rules: no number exists to disclose for a nutrient with no measurable engine field.
- **Red-flag symptoms show no modal at all.** `excessive-thirst-frequent-urination` and `unexplained-rapid-weight-loss` carry empty `nutrientRules` by construction (PRD Story 6's bypass-the-correlation-note requirement) — `getSymptomEducationContent` returns `null` for both, so `SymptomEducationModal` renders nothing, consistent with "no action if unselected/not applicable" rather than inventing a special-case message.
- **A shared `engine/nutrientUnits.ts`** (unit inferred from each `NutrientKey`'s own naming suffix — `sodiumMg` → mg, `vitaminB12Mcg` → mcg, `calories` → the one special-cased kcal) now backs both `conditionEducation.ts` and `symptomEducation.ts`, replacing conditionEducation.ts's original hand-maintained per-nutrient unit table so the two features can't disagree on a unit.
- **Fires only on logging, never on un-logging** — `SymptomChecklist.tsx`'s `toggleSymptom` checks whether the symptom was already selected *before* updating state, and only opens the modal down the newly-selected branch; unlike `ConditionPicker`, there's no separate add/remove function pair to mirror since symptoms have no selection cap.

Covered by `symptomEducation.test.ts` (data-derivation, including the red-flag/requiresData/multi-nutrient/ceiling-direction cases), `SymptomEducationModal.test.tsx` (presentational, including the causation-hedging assertions), `nutrientUnits.test.ts` (the shared helper), and `SymptomChecklist.test.tsx`'s "FDA SaMD educational-transparency modal" describe block.

## Content citation notes

A real bug the owner caught by reading the app, not by reading code: selecting "Persistent fatigue" under Symptoms showed a source line reading "...same reasoning as **condition-rules.json**'s ADHD protein floor" — a raw internal filename, rendered directly in `SymptomEducationModal`.

**Root cause.** `condition-rules.json` and `nutrient-reference-values.json` were originally authored (Phase 3/Phase 9) as *internal engineering documentation* — each rule's `source`/`note` field mixed a real citation (e.g. "NIH ODS Iron Fact Sheet — RDA, adult") with engineering rationale for why that specific number was chosen, often as a cross-reference to another rule, another condition, or the JSON file itself ("...same reasoning as condition-rules.json's ADHD protein floor," "...same data-model gap as CKD's protein rule... Revisit once body-weight capture exists," "...stricter than the general diabetes added-sugar ceiling"). That was a reasonable way to write internal-only content — both files' own top-level `_disclaimer` fields say as much (`"...as engineering judgment for MVP development..."`). It stopped being reasonable the moment `ConditionEducationModal`/`SymptomEducationModal` (this same session's earlier work) started rendering `source`/`note` **verbatim, directly to end users** — a new consumer these fields were never written for.

**The fix was a content edit, not a code change.** `getConditionEducationContent`/`getSymptomEducationContent` already do exactly what they're supposed to: surface the rule's real `source`/`note` unmodified, so the disclosure can never drift from what the evaluator actually uses (see "Condition Education notes" above). The bug was in the *content*, not the pipeline. Went through every `ceiling`/`floor` rule in both files (the only rule types either modal ever renders — `flag`/`requires_data` rules are never displayed, so their source text was left untouched) and rewrote any `source`/`note` that named this repo, another rule, or another condition, into a clean, self-contained, plain-language citation or caveat — e.g. `nutrient-reference-values.json`'s `ironMg`: `"NIH ODS Iron Fact Sheet — RDA, adult (higher premenopausal-female value used as a conservative representative default, same reasoning as condition-rules.json's ADHD protein floor)"` → `"NIH ODS Iron Fact Sheet — RDA, adult"`. Genuinely useful unit clarifications that aren't internal jargon (`"(mcg RAE)"`, `"(mcg DFE)"`, `"(mg NE)"`) were left alone — the rule was "no internal cross-references or engineering-status language," not "no parentheses at all."

**Nothing was lost — the engineering rationale already had a proper home.** The "why a representative default was chosen" reasoning this cleanup removed from the JSON is the same reasoning already narrated in prose, for developers, in "Engine notes" above (`obesity_calorie_ceiling` and `adhd_protein_floor`'s representative-default choices) and "Symptom correlation notes"/"Nutrient caption notes" (the general-reference-vs-condition-rule distinction). Git history preserves the original JSON text too, for anyone doing archaeology on a specific number's provenance.

**Guardrail against recurrence:** both files' top-level `_disclaimer` now says explicitly that `source`/`note` on a displayable rule is rendered verbatim to end users and must never reference this repo, another rule, or another condition by name — full engineering rationale belongs in app/README.md, not the JSON. Backed by a regression test in both `conditionEducation.test.ts` and `symptomEducation.test.ts` that scans every condition/symptom's real disclosed `source`/`note` for `condition-rules.json`/`nutrient-reference-values.json`/`symptom-nutrient-mapping.json` and fails if any of those filenames ever reappear.

**Follow-up, 2026-07-28 — the same leak, in the exact spot this cleanup deliberately left alone.** The paragraph above says `flag`/`requires_data` rules were "never displayed, so their source text was left untouched" — true at the time, but that was a statement about the current call sites, not a permanent guarantee. The owner spotted a source line reading "PRD §3: ADHD additive-avoidance flag..." on Recipe Detail's condition-fit facts (screenshot), with the note going further — reciting the engine's own `evidenceStrength`/status-threshold reasoning ("...set to 'caution' rather than 'conflict' for that reason, and evidenceStrength is 'weak' here (stricter than the PRD's 'moderate' label)..."). Root cause: the Recipe Detail sourcing change earlier this same conversation (see "Fixed 2026-07-28 — Recipe Detail's 'Condition fit'..." above) added `getRuleSource(ruleId)`, the first code path to render a `flag` rule's `source`/`note` to a user — `adhd_artificial_dye_flag`'s content had never been cleaned in the pass above because nothing rendered it yet. Audited every rule in `condition-rules.json` by type, not just the one reported, and found the same "PRD §_N_"/dev-phase-number pattern in three more places nothing renders today but that `reason`/`source` are designed to eventually surface (`diabetes_carb_consistency_pattern`, `obesity_portion_pattern`, `adhd_meal_timing_pattern` — all `requires_data` rules, whose `reason` also referenced "Phase 3"/"Phase 5/9" internally) — fixed all four. Extended the same audit to `symptom-library.json` (two red-flag symptoms' `note` cited "PRD Story 6"/"Phase 9" — dormant today since `RedFlagBanner.tsx` only reads `symptomName`, not `note`) and `symptom-nutrient-mapping.json` (one `requiresData` entry's `reason` cited "The PRD's source table"). Regression coverage widened to match: `conditionEducation.test.ts` now scans every rule type's `source`/`note`/`reason` (not just `getConditionEducationContent`'s ceiling/floor subset) for `PRD`, a section symbol, or a "Phase N" reference; `symptomEducation.test.ts` gained the equivalent check directly against `symptomLibrary`/`symptomNutrientMapping`, including red-flag entries `getSymptomEducationContent` itself returns `null` for. Lesson for next time a new field gets a first-ever renderer: audit that field's content across *every* rule/entry in the file, not just the one the bug report named — "nothing renders this yet" is a description of today's call sites, not a safety property of the content.

**Second follow-up, 2026-07-28 — replacing the three vague (not just internal-referencing) sources the PRD-reference cleanup above left behind.** Removing "PRD §N" text fixed the leak but, for three rules, left a source with nothing concrete behind it: `nafld_alcohol_flag` ("Standard NAFLD/liver-disease dietary guidance: alcohol avoidance" — no named body), `adhd_meal_timing_pattern` ("Some behavioral-health guidance suggests..." — no named body), and `adhd_protein_floor` ("General adult RDA reference..." — names the number but not who sets it). Per the owner's explicit ask ("do a websearch using only valid government sources... to fill the gaps"), searched government/NIH-hosted sources for each:
- `nafld_alcohol_flag` → NIDDK's own "Eating, Diet, & Nutrition for NAFLD & NASH" page states plainly that NAFLD patients should minimize alcohol use, since it can further damage the liver — direct, on-topic, government-authored. (The initial citation quoted NIDDK's own "should minimize" wording near-verbatim; see the next follow-up below for why that itself needed a rewrite.)
- `adhd_protein_floor` → the 0.8g/kg protein RDA is the National Academies of Sciences, Engineering, and Medicine's Dietary Reference Intake value (the body NIH ODS's own fact sheets cite for this number) — now named explicitly instead of "general adult RDA reference."
- `adhd_meal_timing_pattern` → this one stayed genuinely hedged on purpose. Searched specifically for ADHD-and-meal-timing evidence and found the real literature doesn't support a direct claim: PubMed/PMC turns up ADHD circadian-rhythm and timing-*deficit* research (a different topic — how ADHD affects a person's own time perception, not whether regular meals help manage it) plus general-population child research linking regular breakfast/meal consumption to attention and behavior (PMC3737458 and similar), with nothing ADHD-specific and government-reviewed to cite directly. Rewrote the source to honestly reflect exactly that — general-population evidence, explicit "evidence specific to meal timing and ADHD is limited" — rather than overstate a settled ADHD-specific finding that the search didn't find. `evidenceStrength: "weak"` on this rule was already correctly hedged and needed no change.

`obesity_portion_pattern`'s existing "Dietary Guidelines for Americans" citation was checked too (confirmed real and on-topic — DGA's "Part D, Chapter 7: Portion Size" and its own "matching portion sizes to serving sizes... can help with weight management" guidance) and left as-is; it was never actually vague, just not one of the sources with a search receipt until now. `condition-rules.json`'s top-level `_disclaimer` — the one place a source-body list is summarized for future maintainers — updated to add NIDDK and the National Academies alongside the AHA/FDA/NKF/NIH ODS it already named.

**Third follow-up, same day — the real NIDDK citation itself was too directive.** The owner caught it on review: `nafld_alcohol_flag`'s new source ("...NAFLD patients should minimize alcohol use...") reads as the app itself instructing the user, not disclosing a citation — "close to a SaMD compliance flag" in the owner's words, even though the underlying source (NIDDK) is completely legitimate. Presented two options (drop flag-rule sourcing entirely vs. reword to be non-directive); the owner chose to keep sourcing and just fix the phrasing, since it's cheap to get right and only one rule out of ~19 actually had the problem. Reworded to state what NIDDK's guidance *identifies*, not what the user *should do*: "alcohol use is identified as a factor that can further damage the liver in people with NAFLD." Audited every other `source`/`note` in the file for the same class of problem (`should`/`must` aimed at the reader) and found nothing else — every other citation already described a guideline rather than issuing one (e.g. "commonly recommended for..." not "you should..."). Backed by a new regression test in both `conditionEducation.test.ts` and `symptomEducation.test.ts` that forbids the bare words "should"/"must" in any rendered `source`/`note`, deliberately blunt (not just certain directive *phrasings* of those words) since no legitimate citation in this file has ever needed either word.

## Symptom association sourcing notes

**The gap.** The owner selected "Brittle or ridged nails" under Symptoms and noticed the modal cited the NIH ODS Iron Fact Sheet for iron's 18mg target — but that fact sheet doesn't mention nails at all. Tracing it: `SymptomEducationModal` had only ever shown **one** citation per nutrient, `nutrient-reference-values.json`'s `source`, which backs the numeric RDA/DRI target (correctly — 18mg really is NIH ODS's adult-female iron RDA). It said nothing, and was never meant to say anything, about whether the *symptom itself* is actually a documented sign of that nutrient's deficiency. The modal's phrasing ("Iron is commonly associated with this symptom" + "Source: NIH ODS Iron Fact Sheet") read as if one citation backed both claims. It didn't — the association claim had no citation of its own at all, for any of the 70 symptom-nutrient pairs across all 27 non-red-flag symptoms in `symptom-nutrient-mapping.json`.

**The fix: two distinct citations, from two distinct content files, per nutrient block.** New `associationSource: string` field on `SymptomNutrientRule` (`engine/types.ts`), populated per-pair in `symptom-nutrient-mapping.json`, threaded through `getSymptomEducationContent` (`engine/symptomEducation.ts`) alongside the existing `source`. `SymptomEducationModal.tsx` now renders both, explicitly labeled — "Association source: ..." then "Target source: ..." — so it's clear on-screen which citation backs which claim, rather than one unlabeled "Source:" line implying it covers everything above it.

**Researching all 70 pairs, not just the one reported.** Per the owner's ask ("review each symptom for the same gap... using only valid government sources"), parallelized government-source research across all ~19 nutrients involved (4 forks, ~18 nutrients each) — primarily NIH Office of Dietary Supplements fact sheets (Health Professional version, which usually has more deficiency-symptom detail than the Consumer version), falling back to MedlinePlus (NIH/NLM's consumer health encyclopedia, which covers specific clinical signs — like koilonychia for iron — that ODS's food-science-focused fact sheets sometimes omit) and NIH-hosted PubMed Central literature for pairs neither primary source covered. Iron + brittle nails, the original gap, turned out to have an excellent direct match once MedlinePlus's dedicated "Nail abnormalities" article was checked instead of the general Iron-Consumer page — it names koilonychia with the exact "ridged" detail.

**Every citation is real and checkable; nothing was fabricated to fill a slot.** Where research found a claim wasn't well-supported by primary sources, or was actively contradicted, the content was corrected rather than papered over with a citation that doesn't really back it:
- **`vitaminB6Mg`/`folateMcg` + numbness-tingling-hands-feet**, both downgraded `strong` → `moderate`: neither nutrient's own ODS fact sheet supports the deficiency-direction claim (B6's fact sheet lists neuropathy only as an *excess*/toxicity effect, the opposite direction from our floor rule); support comes from secondary PMC literature that itself cautions the causal evidence isn't firmly established.
- **`magnesiumMg` + chronic-constipation**, downgraded `strong` → `moderate`: the only real source found (an NIH-hosted clinical guideline) explicitly calls constipation a "nonspecific" sign of magnesium deficiency, weaker framing than the muscle-cramps/weakness signs that stayed at their original tier.
- **`omega3G` + persistently-dry-eyes**, downgraded `moderate` → `weak`: the flagship trial here is the National Eye Institute's own DREAM trial (535 participants, the largest of its kind) — it found omega-3 supplements no better than placebo. A negative result from the most authoritative available trial is not "moderate" evidence.
- **`vitaminDMcg` + mood-changes-irritability**, downgraded `moderate` → `weak`: NIH ODS's own Vitamin D fact sheet links low vitamin D to depression risk in observational studies, then explicitly adds that clinical trials haven't shown supplementation actually helps — again, the source's own hedge is stronger than our old tag.
- **`fiberG` + frequent-bloating-gas**, evidenceStrength left at its already-lowest `weak` tier but the citation rewritten to be honest about direction: NIDDK's own gas/bloating page describes the mechanism as excess/rapidly-increased fiber fermenting in the colon and *producing* gas — nearly the opposite of a naive "low fiber causes bloating" reading. Kept the pairing (there's a real, if indirect, low-fiber → constipation → bloating chain, and `symptom-library.json`'s own pre-existing note already flags this symptom as "Nonspecific — can reflect excess or deficiency") but the association text now says so plainly rather than implying a direct, well-established sign.

Four of `vitaminDMcg`'s seven pairs (fatigue, brain fog, joint pain, frequent infections) initially came back unsupported by the *consumer-facing* ODS/MedlinePlus pages a fork checked — but each has substantial NIH-hosted PubMed/PMC literature once searched directly (StatPearls on fatigue via secondary hyperparathyroidism, multiple cohort studies on cognitive decline, systematic reviews on musculoskeletal pain, and a well-established body of research on vitamin D's role in immune/respiratory-infection regulation). Kept all four, cited to that literature instead of the consumer fact sheets, with evidenceStrength unchanged — the government backing exists, it just isn't summarized on the page a first pass happened to check.

**Guardrail against recurrence:** `symptom-nutrient-mapping.json`'s `_disclaimer` now states explicitly that `associationSource` is rendered verbatim to end users, must be a real citation for the *association claim specifically* (never the same text as the numeric-target `source`, never fabricated, never an internal cross-reference or a "should"/"must" instruction), and that an unsupported pair doesn't belong in `nutrientRules` at all rather than shipping with an invented citation. Backed by: a content-integrity test (`symptomNutrientMapping.test.ts`) asserting every one of the 70 pairs has a non-empty `associationSource` that is never identical to its nutrient's numeric-target source (the exact failure mode a missing entry would produce, since the `as SymptomMapping[]` cast on this JSON doesn't enforce required fields at compile time); and the existing PRD-reference/`should`-`must` regression tests in `symptomEducation.test.ts`, widened to scan `associationSource` alongside `source`.

## Symptom simplification notes

The owner asked a direct question after reviewing the app: "are the frequency and notes ever used in calculations or analysis for symptom selection?" A full-repo trace (Explore agent, not assumed from memory) found the answer was no, for either field, anywhere:

- `evaluateSymptomCorrelations` (`engine/symptomCorrelation.ts`) takes only `loggedSymptomIds: string[]` — no frequency parameter exists in its signature at all. `TrackerScreen.tsx` stripped both fields before calling it (`symptomEntries.map((e) => e.symptomId)`).
- Red-flag banner routing keys only on `symptomId` against `symptom-nutrient-mapping.json`'s `isRedFlag` — frequency never gated it.
- No LLM prompt ever included either field — `backend/src/services/bedrockExplain.ts` documents that symptoms are excluded from Bedrock prompts entirely (see "Nutrient caption notes" above).
- No gamification/badge/streak logic references either field.
- `severity` (a 1–3 int mechanically derived from `frequency` on every save, per the original "Onboarding notes" decision above) was inert twice over — derived and written, but never read back by anything either.

Both fields were collected, stored, and faithfully redisplayed in the UI and the local data export — genuinely dead weight, not a UI bug. Per the owner's follow-up ("let's remove them"), removed outright rather than left as unused-but-harmless:

- **Schema v10** (`schema.ts`/`migrations.ts`): drops `user_symptoms.severity`/`frequency`/`notes` via three `ALTER TABLE ... DROP COLUMN` statements in the v9→v10 migration step. Modern SQLite (3.35+) supports `DROP COLUMN` directly — no table-rebuild dance needed, matching this migration file's existing `DROP TABLE IF EXISTS` precedent (v5→v6) for the "confirmed dead, remove outright" pattern. `UserSymptom.ts` (the model) and `UserSymptomEntry` (the app-facing type in `data/userSymptoms.ts`) now carry only `symptomId` (plus `loggedAt`, kept — it's a legitimate timestamp, not part of what was investigated or found dead).
- **`SymptomChecklist.tsx`**: the segmented control (Occasional/Frequent/Persistent) and the free-text note input are gone from the "Selected" card, which now shows just the symptom name and a Remove link — the same shape `ConditionPicker`'s selected rows use, minus the (still-present, still-legitimate, not investigated here) per-condition notes field that feature has of its own.
- **Docs**: PRD Story 6's AC and its §3 local-database bullet, and the design guide's §1.1 step 3 and §2.5 form-controls list, all described severity/frequency/notes as a requirement — updated to reflect the simplified checklist, with a dated correction rather than silently rewriting history.

Covered by a rewritten `userSymptoms.test.ts` (save/read round-trip and wipe-and-rewrite semantics, minus the now-deleted severity-sync case) and a rewritten `SymptomChecklist.test.tsx` (selecting/deselecting adds to and removes from the "Selected" list; saving persists symptom ids only) — the FDA SaMD educational-transparency modal's own describe block was untouched, since that feature never depended on frequency/notes in the first place.

## Notifications notes

Local (device-scheduled) notifications, not true remote push — consistent with this app's local-only, no-accounts architecture (nothing about a user's plan/streak/badges needs to leave the device to trigger a reminder). `expo-notifications`' local scheduling is handled entirely by the OS notification system once scheduled — it fires even if the app is fully closed, no server or background task involved in delivery itself. Four types, all owner-requested 2026-07-24, capped at **2/day total** with owner-confirmed priority **badge-earned > plan-gap drip > weekly reminder > meal check-in**:

- **Weekly planning reminder** and **meal check-in digest** — the design guide's §4 spec (already had working preference UI/data table since Phase 2, never actually wired to delivery until now). Content follows the design guide's exact wording ("Ready to plan next week?" / "You've planned 3 of 7 days — want to finish the week?" / "How did lunch and dinner go today?").
- **Plan-gap drip** (new) — re-engagement nudges at configurable day-offsets (bundled default `[2, 5, 7, 14]`) since the latest `planned_meals` date is in the past. Evergreen, threshold-*bucketed* copy (≤3 days / ≤9 days / longer), not exact-day-matched, so it stays correct for whatever the deployed `/config` schedule actually is.
- **Badge-earned push** (new) — for a badge earned while the in-app toast (Phase 14) wasn't visible to see it (app backgrounded, or the earning screen isn't Progress/Tracker). Never double-fires: badge-awarding is already idempotent, so whichever runs first — a screen's own `computeGamificationSnapshot` call, or this feature's own — "claims" the celebration.

**The one real constraint this feature is honest about**: Expo-managed apps have no general-purpose background execution on either platform — no headless-JS/background-fetch task, nothing. Every notification is *evaluated* from `domains/notifications/notificationScheduler.ts`'s single entry point, `recomputeAndScheduleNotifications`, triggered from exactly two places — `RootNavigator.tsx`'s app-launch effect and an `AppState` `'active'` (foreground-resume) listener — not threaded through every planning/favoriting mutation call site across 6+ recipe-card screens.

That does **not** mean every notification only *fires* at that moment, though: anything with a knowable future date is scheduled with a real OS `DATE` trigger, and the OS delivers it independent of app state from then on, exactly like the weekly reminder and meal-check-in digest already did. This matters most for the plan-gap drip — its whole purpose is to reach a user who has *stopped* opening the app, so it cannot depend on a future app-open to be evaluated live. Each run computes the current gap anchor and prescheules every not-yet-crossed threshold as its own future `DATE` trigger; only a threshold *already* crossed by the time the app happens to be reopened fires immediately (`trigger: null`, one at most — earlier tiers are superseded, never sent retroactively). `badge_earned` is the one type that's genuinely unpredictable in advance (there's no way to know ahead of time when a badge will be earned) and so is always evaluated live, `trigger: null`.

Because the drip's *anchor* itself can become stale — the user plans again, resolving the gap, before a prescheduled notification fires — every run also cancels any pending OS drip-gap notification whose dedupe key no longer matches the current anchor (`cancelStaleDripNotifications`, via `getAllScheduledNotificationsAsync`/`cancelScheduledNotificationAsync`). No other type needs this: their content is simply only as fresh as the last app-open that scheduled it (once scheduled, not revisited to refresh content later — a deliberate scope simplification, same bounded-freshness tradeoff already accepted for badge/drip copy generally), which is fine since their underlying target (this week's plan, tonight's unlogged meals) can't retroactively become *invalid* the way a resolved plan-gap can.

The 2/day cap is enforced **per target day**, not per app-open — a notification prescheduled a week out competes for *that* day's 2 slots, not today's (`notification_log.sent_at` holds the actual scheduled fire time; `data/notificationLog.ts`'s `getSentCountForDay` counts by day). Within a day, the owner-confirmed priority order (badge-earned > plan-gap drip > weekly reminder > meal check-in) decides which candidates win when more are eligible than slots remain.

**Meal-slot → typical clock time** (needed for "~90 minutes after a planned meal's typical time," and nothing in the schema maps `meal_slot` to a clock time): breakfast 8:00, lunch 12:30, dinner 18:30, snack 15:00, engineering defaults — easily retuned in `notificationScheduler.ts`, nothing else depends on the exact values. The end-of-day digest itself fires at a fixed 20:30 (or immediately if already past that when detected).

**Plan-gap anchor when the user has never planned anything at all**: `notification_preferences.createdAt` (`data/notificationPreferences.ts`'s `getNotificationPreferencesCreatedAt`) — the moment onboarding's notification step (or a later Settings save) first completed, since nothing else in the schema tracks "onboarding completed at."

**The drip schedule is backend-served, not bundled** (owner's explicit ask — "make this configurable... easily changed without a code change"): `GET /config` returns `DRIP_SCHEDULE_DAYS`, a plain Lambda env var (not a Secrets Manager secret — the day-offset numbers aren't sensitive), changeable via `aws lambda update-function-configuration` with zero app rebuild. `providers/real/remoteNotificationConfig.ts` falls back to a bundled `[2, 5, 7, 14]` default on any failure (network, auth, malformed response) — no local persistence, this app is otherwise fully offline-tolerant and a low-stakes tuning value doesn't need a cache table. See `infra/README.md`/`backend/README.md` for the exact change command.

**New schema (v8): `notification_log`** — one row per notification actually scheduled, backing both the 2/day cap (count rows whose `sent_at` falls on a given target day, not just today — see above) and per-instance dedup (`dedupe_key`, shaped per type — see `notificationScheduler.ts`'s doc comments for the exact key format per type).

**Nutrient-goal encouragement** ("you're close to meeting your nutrient goals," an owner example) rides along on the drip message's body rather than being a 5th standalone type — `engine/notificationContent.ts`'s `buildNutrientGoalMessage` deliberately only considers `fromConditionRule: false` micronutrient-grid rows, since those are always general-DRI-adequacy (floor/target) semantics; a condition-rule match could instead be a *ceiling* (e.g. CKD's potassium limit), where "close" means "approaching a limit," the opposite framing — excluded to avoid ever encouraging a user toward a ceiling.

## Running

Expo Go will **not** work — WatermelonDB is a native module, so every run below builds a custom dev client. `DEVELOPER_DIR`/`JAVA_HOME`/`ANDROID_HOME` only need exporting once per shell session.

```bash
npm start           # Metro bundler alone (app must already be installed once, below)

# iOS
export DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer
cd app && npx expo run:ios          # prebuilds ios/ (gitignored) on first run, then builds + launches

# Android
export JAVA_HOME=/opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home
export ANDROID_HOME=/opt/homebrew/share/android-commandlinetools
export PATH="$JAVA_HOME/bin:$ANDROID_HOME/cmdline-tools/latest/bin:$ANDROID_HOME/platform-tools:$ANDROID_HOME/emulator:$PATH"
emulator -avd Pixel_9_API_36 -no-boot-anim &         # boot the emulator first
cd app && npx expo run:android      # prebuilds android/ (gitignored) on first run, then builds + launches
```
