# Plan: Condition-Aware Nutrition Companion (React Native)

> Source PRD: `diet-app-prd.md` (Condition-Aware Nutrition Companion, Draft v1.0, July 2026)

## How to use this plan with Claude Code

- **One phase per session where practical.** At the start of each phase, have Claude Code read this entire plan file *and* the source PRD, not just the phase's own section — full context costs little relative to a Claude Code Max/20x plan's usage allowance and avoids re-deriving architectural decisions mid-phase.
- **Don't split a phase further just to make it "smaller."** Each phase below is sized as a complete vertical slice (schema + logic + UI + tests) specifically so a single session can hold the whole slice in context and finish it in one pass, rather than losing context across a resumed session.
- **🛑 MANUAL STEP** marks anything requiring you (the owner) to act outside Claude Code — account creation, console approvals, email-confirmed signups, or anything else Claude Code cannot do via CLI/API. Claude Code should stop and surface these explicitly rather than working around them.
- Checkboxes (`[ ]`) are meant to be checked off in this file directly as phases complete, so progress is tracked in the repo, not just in conversation history.

---

## Architectural decisions

Durable decisions that apply across all phases — do not revisit these mid-implementation without flagging it explicitly:

- **Client:** React Native, React Navigation for routing.
- **Local database:** SQLite via WatermelonDB. Core tables: `conditions`, `symptoms`, `user_conditions`, `user_symptoms`, `food_log`, `recipes_cache`, `nutrient_cache`.
- **Content tables:** the condition-rules table and symptom-nutrient mapping table are **bundled versioned JSON**, not server-driven, at MVP — they ship with the app and update via app releases or a lightweight content-sync job (not a general backend database).
- **No user accounts.** The app is local-only, single-device. Where the client needs to reach AWS (Bedrock only), it authenticates via an **AWS Cognito unauthenticated identity pool** for scoped, temporary credentials — not a login system, not a hardcoded API key embedded in the client.
- **Backend:** AWS Lambda + API Gateway, a thin stateless proxy. It never persists user medical history, symptoms, or tracker data server-side. Its only jobs: read secrets, call USDA FoodData Central, call Bedrock, return results.
- **Secrets:** AWS Secrets Manager holds every third-party API key (USDA FDC now; Edamam/Spoonacular later for the Pro tier). Lambda reads secrets at runtime. No key ever ships in the mobile client or gets committed to source control.
- **LLM:** AWS Bedrock (Claude model family) + Bedrock Guardrails, invoked **only** from the backend, never directly from the client.
- **Third-party service boundaries:** USDA FoodData Central (backend-called, cached) · MyPlate Kitchen / Nutrition.gov (backend-side ingestion, seed dataset first) · Bedrock (backend-only).
- **Core safety architecture (applies to every LLM-touching phase):** the LLM explains and narrates; it never originates a numeric threshold, a medical claim, or a causal statement about a symptom. Every phase involving Bedrock must preserve this.

---

## [x] Phase 0: AWS & Project Infrastructure Setup

**User stories**: none directly — foundational for all later phases

### What to build

Infrastructure only, no app feature code. Establish the AWS resources and secrets scaffold that later phases depend on, using Infrastructure-as-Code (recommend AWS CDK in TypeScript — pairs naturally with the JS/RN stack) so the setup is reproducible and reviewable.

**Claude Code can do, assuming AWS CLI credentials are already configured locally:**
- Scaffold a CDK (or Terraform, if preferred) stack defining: an IAM execution role for Lambda (least-privilege: Secrets Manager read, Bedrock invoke, CloudWatch logs only), a Secrets Manager secret (e.g. `diet-app/api-keys`) with placeholder keys for `USDA_FDC_API_KEY`, `EDAMAM_API_KEY` (future), `SPOONACULAR_API_KEY` (future), a Cognito Identity Pool with unauthenticated access enabled, and empty Lambda/API Gateway resource shells (wired up fully in Phase 6).
- Write `infra/README.md` documenting deploy commands and what each resource is for.

**🛑 MANUAL STEPS (owner action required — Claude Code cannot do these):**
- [x] Create/confirm an AWS account and billing setup.
- [x] Configure local AWS CLI credentials (IAM user or SSO profile) that Claude Code's environment can use — Claude Code cannot generate its own AWS access keys without an already-authenticated session. (Dedicated `claude-code-deploy` IAM user, `AdministratorAccess` for the deploy identity; runtime least-privilege lives in the stacks themselves.)
- [x] **Enable AWS Bedrock model access** for the target Claude model in your chosen AWS region. AWS retired the manual "Model access" console page — foundation models now auto-enable account-wide on first invoke. Verified live 2026-07-19 with a real `InvokeModel` call to Claude Haiku 4.5 via Bedrock (`us.anthropic.claude-haiku-4-5-20251001-v1:0`), which returned a real response. No console action was needed. This also surfaced that current Claude models require cross-region inference profiles (routes span us-east-1/us-east-2/us-west-2) — `BackendStack`'s Lambda IAM policy was updated accordingly.
- [x] Sign up for a **free USDA FoodData Central API key** at `fdc.nal.usda.gov/api-key-signup` (email-confirmed signup, cannot be automated).
- [ ] Set a billing alarm/budget in AWS Budgets — recommended given Bedrock/Lambda are usage-based costs and this is a solo-owner operation with no team to catch a runaway bill.

### Acceptance criteria
- [x] IaC stack deploys cleanly to a dev AWS account (`cdk deploy` or equivalent, zero errors) — all 3 stacks (`DietAppSecrets-dev`, `DietAppBackend-dev`, `DietAppCognito-dev`) deployed 2026-07-19; API confirmed rejecting unsigned requests (403), proving IAM auth is actually enforced, not just configured.
- [x] Secrets Manager secret exists with placeholder keys, confirmed reachable by the Lambda execution role's policy (a permissions check, not a full Lambda yet)
- [x] Owner has confirmed Bedrock model access is enabled (explicit check-in, not assumed) — confirmed by owner 2026-07-19.
- [x] Owner has supplied a USDA FDC API key to be loaded into Secrets Manager — loaded 2026-07-19, verified present (not placeholder/empty) without ever displaying the key value.

---

## [x] Phase 1: RN App Scaffold & Local Database Schema

**User stories**: foundational (supports 1, 4, 6)

### What to build

Initialize the React Native project and navigation shell (Onboarding, Home/Tracker, Conditions, Symptoms, Recipes, Recipe Detail, Settings — placeholder screens are fine). Implement the WatermelonDB schema for all core tables listed in the architectural decisions above. No business logic yet — this phase proves the schema and navigation shell work end-to-end.

**Decisions confirmed 2026-07-19** (owner asked when ambiguous, per the standing directive):
- Android: no SDK/emulator on this dev machine — iOS-only verification for this phase, Android deferred as a documented gap, not attempted. **Resolved 2026-07-20, see below.**
- Navigation shell built to the design guide's §1.5 5-tab bottom-bar IA (Planner/Tracker/Cookbook/Progress/Settings), not the implementation plan's flat screen list above — owner corrected an initial misread of their own answer, confirming the design guide's IA is the one to build. See `app/README.md` "What's here" for the resulting navigator structure (`RootNavigator` -> `MainTabs` -> `SettingsStack`).
- Schema is at the table level in the plan, not the column level (no PRD file exists in `/plans` to specify fields) — column design was Claude Code's engineering judgment; see `app/README.md` "Schema notes" for the reasoning.

### Acceptance criteria
- [x] RN project builds and runs on both an iOS simulator and an Android emulator — **verified 2026-07-20** on the owner's new Mac (macOS 15.7.4 Sequoia), resolving the prior machine's blocked CocoaPods/Ruby toolchain and missing Android SDK. Both platforms required real fixes surfaced only by an actual native build/compile (a CocoaPods dependency conflict, an upstream Swift compiler bug, three rounds of Babel plugin-ordering issues, and an Android JSI-wiring incompatibility with RN's New Architecture) — full diagnostic trail in `app/README.md`'s "Native builds (iOS + Android)" section. End-to-end verified: fresh installs on both platforms walk through the full onboarding wizard and persist real WatermelonDB writes (Conditions save) with zero crashes.
- [x] WatermelonDB schema/migrations run cleanly; every table from the architectural decisions exists — verified via a real (not mocked) `SQLiteAdapter` write-then-read against all 7 tables, `app/src/data/__tests__/database.test.ts`, backed by `better-sqlite3` under Node; now also confirmed on real iOS/Android builds (schema v3 sets up successfully on-device, per the AC above).
- [x] Navigation shell renders all top-level screens (placeholder content acceptable) — verified via an actually-executed React render + navigation traversal (not just a typecheck): `app/src/navigation/__tests__/RootNavigator.test.tsx` renders `RootNavigator`, enters the tab bar from Onboarding, visits all 5 tabs, drills into the Settings tab's nested Conditions/Symptoms screens, and pushes Recipe Detail with a route param. Now also confirmed on real iOS/Android builds.
- [x] At least one write-then-read round-trip test exists (e.g., insert a dummy condition row, read it back) — same test as above (creates a `Condition` row, reads it back by id, asserts all fields match).

---

## [x] Phase 2: Medical History Onboarding (Conditions + Symptoms)

**User stories**: 1, 6 (data capture only — no correlation logic yet, that's Phase 9)

**Built out of sequence, after Phases 3/4** — the owner asked to jump ahead to those first since neither depended on the onboarding UI itself.

### What to build

The full onboarding flow: condition picker sourced from the 7-condition MVP library (cap of 5 active conditions; selecting a 6th triggers a "deprioritize one" prompt rather than silently dropping one), and a symptom checklist sourced from the 28-symptom library with severity/frequency capture and free-text notes for both conditions and symptoms. Everything writes to the local DB only. Include a post-onboarding screen to view/edit selected conditions and logged symptoms at any time.

The two libraries (condition-rules table and symptom-nutrient mapping table) should be bundled as versioned JSON files, referenced by this phase's UI but not hardcoded into components — this matters because Phases 3 and 9 consume the same JSON.

**Decisions confirmed 2026-07-19** (owner asked when ambiguous, per the standing directive):
- **Severity/frequency data model:** the design guide describes one combined 3-level segmented control (Occasional/Frequent/Persistent) per symptom, but the Phase 1 schema has two separate fields (`severity: number`, `frequency: string`). Owner chose one combined control (per the design guide), with `severity` derived from `frequency`'s rank rather than captured independently — no schema change. See `app/README.md` "Onboarding notes".
- **Onboarding re-entry behavior:** Phase 1 always showed Onboarding first regardless of prior completion. Owner chose to add a real check (`hasCompletedOnboarding`, gating `RootNavigator`'s initial route on whether at least one condition is already selected) rather than leave it always-show.
- **Wizard scope, not asked about at the time — settled by the schema itself:** the design guide's full 6-step flow also includes food-preferences and notification-preferences steps, but at the time neither had a backing WatermelonDB table (the architectural decisions section lists only 7 core tables) and neither was assigned to any numbered phase. Originally built Welcome -> Conditions -> Symptoms -> Summary only. **Notification preferences was subsequently added — see "Addendum" below; food preferences remains deferred**, still no backing schema, still not requested.
- **The PRD's symptom table has 29 rows (27 regular + 2 red-flag), not 28** — transcribed all 29 faithfully into `symptom-library.json`; "28-symptom library" elsewhere in these docs is the PRD's own informal rounding, not a discrepancy.

### Acceptance criteria
- [x] User can select up to 5 conditions from the full library; a 6th selection attempt triggers the deprioritization prompt (not a silent drop) — `ConditionPicker`, in-context banner + swap-in/cancel, not a blocking `Alert`, verified via `ConditionPicker.test.tsx`.
- [x] User can log any number of symptoms with severity/frequency and free text — `SymptomChecklist`, verified via `SymptomChecklist.test.tsx`.
- [x] All entries persist locally across app restarts — real WatermelonDB write/read verified via `userConditions.test.ts`/`userSymptoms.test.ts`; cross-restart persistence itself rests on the same real `SQLiteAdapter` guarantee Phase 1's `database.test.ts` already verifies (no separate named-db restart test was added, deliberately — see that reasoning in `app/README.md` if revisited).
- [x] Condition and symptom library content lives in versioned JSON files, not inline component code — `app/src/content/condition-rules.json` (Phase 3) and `app/src/content/symptom-library.json` (this phase).
- [x] Edit/remove flow works for both conditions and symptoms post-onboarding — `SettingsStack` mounts the same `ConditionPicker`/`SymptomChecklist` components with `onComplete: () => navigation.goBack()`, `submitLabel: "Save"`; verified via `RootNavigator.test.tsx`'s Settings integration test.

### Addendum: notification preferences (2026-07-19, owner-requested, beyond this phase's original AC list)

After Phase 2 shipped, the owner asked directly to build out the design guide's deferred notification-preferences step (design guide §1.1 step 5, §1.6, §4 — this content exists only in the design guide, not the PRD, which has no notification-related content at all). Added as a fourth `OnboardingStack` step (Conditions -> Symptoms -> **NotificationPreferences** -> Summary) and a new Settings edit screen, both mounting a new shared `NotificationPreferencesForm` component following the same reuse pattern as `ConditionPicker`/`SymptomChecklist`.

**Decisions confirmed 2026-07-19:**
- **Check-in granularity timing:** asked whether the digest-vs-per-meal choice belongs at onboarding or only in Settings later. Owner initially picked "Settings-only, default to digest" (matching the design guide's literal step-5 wording), then explicitly corrected mid-build to "ask at onboarding too" — implemented that way; granularity chips appear inline as soon as meal check-ins are toggled on, within the same onboarding step, not deferred to a later Settings visit.
- **Time-of-day capture, not asked about — an engineering-judgment scoping call:** rather than add a native time-picker dependency for minute-level precision the design guide never asked for, `NotificationPreferencesForm` uses curated preset time slots (Morning/Midday/Afternoon/Evening/Night) as chips, consistent with the chip-based UI vocabulary already used elsewhere in onboarding.

This required the schema's first real migration (v1 -> v2, `notification_preferences` table, singleton — at most one row) rather than just a version bump with nothing to migrate.

**Scope note:** this only captures the *preference data*. Actually scheduling real device notifications (`expo-notifications` calls, permission requests, foreground handlers, Android notification channels, the cancel/reschedule reconciliation logic described in the architecture doc §2) is not part of this work — that's a distinct, not-yet-scheduled piece of work for whichever phase actually builds the Planner/Tracker features these notifications are about.

**Superseded by the food-preferences addendum below:** `NotificationPreferences` was originally added as `OnboardingStack`'s 4th step, directly after Symptoms. Once food preferences was added, it moved to 5th (after FoodPreferences), matching the design guide's own step order (4 = food preferences, 5 = notification preferences) — see below.

### Addendum: food preferences (2026-07-19, owner-requested, beyond this phase's original AC list)

After the notification-preferences addendum above, the owner asked directly to build out the design guide's other deferred step — food preferences (design guide §1.1 step 4). Inserted as `OnboardingStack`'s 4th step, between Symptoms and NotificationPreferences (Conditions -> Symptoms -> **FoodPreferences** -> NotificationPreferences -> Summary), matching the design guide's step order exactly — `OnboardingStack` now covers all 6 of its steps. Also added a new Settings edit screen, both mounting a new shared `FoodPreferencesForm` component following the same reuse pattern as the other three onboarding components.

The design guide's food-preferences spec is thin — one sentence naming four sub-categories (dietary pattern, allergies/intolerances, disliked ingredients, cooking time/equipment), only one of which is fully specified ("disliked ingredients: free-form tag input"). The PRD has no food-preference content at all beyond naming it as a stored data category. Before building, asked the owner what concrete option lists to use for the other three sub-categories, since none are enumerated in either source document (dietary pattern names 4 examples then "etc."; allergies/intolerances has no list; cooking time/equipment cites "the earlier data-source research" — MyPlate Kitchen's filter taxonomy — which isn't in this repo).

**Decisions confirmed 2026-07-19:**
- **Dietary pattern list:** 7 options (Omnivore, Vegetarian, Vegan, Pescatarian, Flexitarian, Keto, Paleo) rather than just the design guide's 4 named examples.
- **Allergies/intolerances list:** the FDA/FASTER Act "Big 9" major food allergens (Milk, Egg, Fish, Shellfish, Tree nuts, Peanuts, Wheat, Soybeans, Sesame) plus Lactose intolerance and Gluten sensitivity, rather than free-form tag input only — the same public-authoritative-source approach already used for condition-rules thresholds (Phase 3).
- **Cooking time/equipment scope:** build now with a proposed taxonomy (time bands under 15/15-30/30-60/60+ min; equipment: stovetop, oven, slow cooker, pressure cooker, air fryer, microwave, no-cook) rather than defer the sub-step until the actual MyPlate Kitchen filter taxonomy could be confirmed — owner accepted this isn't source-verified and may need revisiting.

This required the schema's second real migration (v2 -> v3, `food_preferences` table, singleton — at most one row, same reasoning as `notification_preferences`). Unlike the weekly reminder, nothing in this step has a "no default" requirement, so the whole step — and every field within it — is skippable; `FoodPreferencesForm`'s submit button is never disabled.

**Scope note, same as the notification addendum:** this only captures *preference data*. Actually using these preferences to filter/match the recipe corpus (Phase 4's `Recipe`/`RecipeSummary` type currently has no dietary-pattern, allergen, or equipment tags at all) is separate, not-yet-scoped work.

---

## [x] Phase 3: Nutrient Engine Foundation

**User stories**: foundational (supports 2, 3, 4)

### What to build

The deterministic core, unit-testable in isolation with no UI dependency. Two pieces:

**(a) USDA FoodData Central client, stubbed.** Define a `NutrientDataProvider` interface. Ship a mock implementation returning realistic canned nutrient data for a small fixed set (10+) of representative test foods — the real USDA key isn't wired in yet (that's Phase 6, contingent on the Phase 0 manual step). Structure the interface so the real implementation is a drop-in replacement with no call-site changes.

**(b) Condition-rules evaluator.** The bundled JSON condition-rules table (ceilings/floors/pattern flags, covering all 7 MVP conditions per the PRD) plus a deterministic evaluator function that takes a food/recipe's nutrient profile and the user's active conditions, and returns a per-condition fit status (fits/caution/conflict) *and* the specific numeric fact driving that status (e.g., "68% of daily sodium limit").

This phase is the concrete implementation of the PRD's "LLM explains, never calculates" principle — nothing here should require or assume an LLM call.

**Decisions confirmed 2026-07-19** (owner asked when ambiguous, per the standing directive):
- No PRD file existed anywhere in this repo at the start of this phase — the owner located it at `/Users/kennethshipman/Claude/Diet App/diet-app-prd.md` and it's now copied into `plans/diet-app-prd.md`. This supplied the real 7-condition MVP table and rule types the earlier phases' docs only partially referenced (they named categories and gave "diabetes + CKD" as an example, but never the actual condition list or any numeric threshold).
- Numeric ceiling/floor thresholds are sourced from published public clinical guidelines (AHA, FDA, NKF/KDOQI, NIH ODS), cited per rule — owner's explicit choice among three options offered (the alternative being conservative unsourced placeholders, or owner-supplied exact values). Per the PRD's own evaluation strategy, this table needs contracted-RD review before it's considered final; see `app/README.md` "Engine notes".
- Phase 2 (Medical History Onboarding) was skipped — the owner asked to proceed directly to Phase 3, which doesn't depend on the onboarding UI, only on the condition-rules content. Flagged in both READMEs so it doesn't read as an oversight.
- Several rule-scoping calls were made as engineering judgment, not asked about individually since they follow directly from the phase's own stated scope (a *single* food/recipe's nutrient profile, not a multi-meal history): pattern rules requiring multi-meal temporal data (carb-consistency, meal-timing) or user data not yet captured (CKD's body-weight-scaled protein) are marked `requires_data` and explicitly surfaced as "not evaluated" rather than approximated; floor rules are capped at "caution" and never reach "conflict". Full reasoning in `app/README.md` "Engine notes".

### Acceptance criteria
- [x] `NutrientDataProvider` interface defined; mock implementation covers at least 10 representative test foods — 12 foods, `app/src/providers/mock/foods.ts`, verified via `app/src/providers/mock/__tests__/MockNutrientDataProvider.test.ts`.
- [x] Condition-rules JSON covers all 7 MVP conditions with ceiling/floor/pattern rules as specified in the PRD — `app/src/content/condition-rules.json`; pattern rules encoded as `requires_data` (see Engine notes above) rather than silently omitted.
- [x] Evaluator has unit tests for: single-condition fit, single-condition conflict, and a genuine multi-condition conflict (diabetes + CKD sodium/potassium, per the PRD's example) — all in `app/src/engine/__tests__/evaluator.test.ts`, plus additional coverage for the caution boundary, floor-rule capping, flag rules, and `requires_data` handling.
- [x] Evaluator output always includes the specific numeric fact required for later LLM grounding — never just a flag with no number behind it — every `RuleEvaluation.fact` is populated, including `requires_data` rules (which state their reason instead of a number, rather than nothing at all).

---

## [x] Phase 4: Recipe Corpus & Fit Evaluation UI

**User stories**: 2

### What to build

Recipe browse/search/detail screens. Recipe content itself is stubbed: define a `RecipeProvider` interface with a seed implementation of 10–20 hand-entered recipes (full nutrient panels included), standing in for the real MyPlate Kitchen/Nutrition.gov ingestion pipeline — bulk-access terms with USDA/NAL aren't confirmed yet per the PRD's flagged risk, so don't build a scraper against assumptions about those terms. Recipe detail screen wires into the Phase 3 evaluator to display per-condition fit status and its underlying numeric facts.

**Decisions confirmed 2026-07-19** (owner asked when ambiguous, per the standing directive):
- **Recipe browse/search location:** the design guide frames the Cookbook tab specifically as "saved/favorited recipes" (favoriting isn't built until later) and describes full corpus search as reached via the Planner's suggestion-sheet "search directly" option — but the Planner's weekly-grid/suggestion-sheet UI isn't one of this plan's 10 numbered phases, and this phase's own acceptance criteria require a working list/search screen now. Owner chose to nest it under Cookbook (`CookbookStack`: CookbookHome -> RecipeList) rather than putting it directly in the Cookbook tab screen, so real favoriting can be added later without renavigating. See `app/README.md` "Recipe UI notes".
- **Active-conditions source for fit evaluation:** Phase 2 (which would populate `user_conditions`) was skipped, so that table is empty right now. Owner chose to wire the real WatermelonDB read anyway (`getActiveConditionIds`) rather than a temporary hardcoded demo set — forward-compatible, no throwaway code, and the screen shows an explicit empty state until Phase 2 exists. Unit tests seed the table directly to prove the wiring.

### Acceptance criteria
- [x] `RecipeProvider` interface defined; seed implementation returns 10–20 recipes with full nutrient panels — 15 recipes, `app/src/providers/mock/recipes.ts`, verified via `app/src/providers/mock/__tests__/SeedRecipeProvider.test.ts`.
- [x] Recipe list/search/detail screens work against the seed data — `RecipeListScreen.tsx` (search-as-you-type) and `RecipeDetailScreen.tsx`, verified via dedicated component tests and an end-to-end `RootNavigator.test.tsx` integration test (Cookbook -> Browse recipes -> RecipeList -> RecipeDetail).
- [x] Recipe detail screen shows fit/caution/conflict per active condition, using the Phase 3 evaluator — active conditions read from the real `user_conditions` table via `getActiveConditionIds`; empty state shown when none exist (expected pre-Phase-2).
- [x] Cross-condition conflicts are shown explicitly, never silently resolved to a single condition's answer (per PRD Story 2) — verified at both the provider/evaluator layer and the UI layer using two deliberately-crafted seed recipes (`homestyle-miso-ramen-bowl`, `cinnamon-roll-french-toast-bake`) that mirror the PRD's own "diabetes-friendly recipe exceeds a CKD sodium ceiling" example in both directions.

---

## [x] Phase 5: Food Tracker

**User stories**: 4

### What to build

Manual food entry and log-from-recipe (portion-scaled) logging, both writing to `food_log`. Daily/weekly running nutrient totals computed against every active condition's thresholds via the Phase 3 evaluator. A tracker view showing running totals per active condition.

**Decisions confirmed 2026-07-20** (owner asked when ambiguous, per the standing directive):
- **Tracker summary scope:** the design guide's Running Summary mockup (§1.3) includes a macro-breakdown chart, a micronutrient-vs-DRI grid, an LLM recap, and a streak tie-in — several needing things this phase doesn't otherwise build (vitamins/minerals fields on `NutrientProfile`, a DRI reference table, an `ExplanationProvider`). Owner chose to build the full mockup now rather than defer it to match this phase's own smaller AC list. The streak/badge tie-in itself was out of scope at the time — it depended on the Progress tab's gamification system, which wasn't part of any numbered phase yet, not just a Phase-5-vs-mockup scope call. (Now scoped and closed by Phase 14.) See `app/README.md` "Tracker notes".
- **Weekly evaluation window:** a rolling 7-day window ending today (not a Mon-Sun calendar week) — "this week" always means today and the 6 days before it.
- **Manual entry scope:** restricted to the mock `NutrientDataProvider`'s 12-food catalog rather than also allowing free-text entry with no nutrient data — every logged entry stays evaluable, consistent with this repo's existing "no silent guessing on safety-relevant numbers" precedent (Phase 3's `requires_data` rules).

### Acceptance criteria
- [x] Manual entry and recipe-based logging both persist to `food_log` — `logManualFoodEntry`/`logRecipeEntry` in `app/src/data/foodLog.ts`, verified via a real WatermelonDB round-trip (`foodLog.test.ts`) and `AddLogEntryScreen.test.tsx`.
- [x] Daily/weekly totals compute correctly against multiple simultaneous conditions — `TrackerScreen` aggregates `food_log` entries via `sumNutrientProfiles`/`scaleNutrientProfile` (`app/src/engine/aggregate.ts`) and evaluates the total with the unmodified Phase 3 `evaluateNutrientProfile`; verified with a genuine multi-condition case (diabetes fits, CKD conflicts on the same aggregated total) in `TrackerScreen.test.tsx`.
- [x] Tracker view updates live as entries are added, per active condition — `TrackerScreen` refetches on focus (`useFocusEffect`) so a newly logged entry from `AddLogEntryScreen` appears immediately on return, verified end-to-end in `RootNavigator.test.tsx`.

---

## [x] Phase 6: AWS Backend Proxy

**User stories**: foundational (supports 3, 5, 6 via later phases)

### What to build

The real Lambda + API Gateway backend. Client-side: implement the Cognito unauthenticated-identity sign-in flow to obtain scoped temporary credentials before calling the backend. Backend-side: Lambda reads `USDA_FDC_API_KEY` (and placeholders for future keys) from Secrets Manager at runtime, exposes a real USDA FDC lookup endpoint, and stubs a Bedrock-invocation endpoint (wired to a live prompt in Phase 7). Configure Bedrock Guardrails now even though nothing calls them yet: block diagnostic/treatment claims and block symptom-causal claims, per the PRD.

This is the point where Phase 3's mock `NutrientDataProvider` gets a real implementation behind the same interface — **only swap it in after confirming with the owner that the USDA key is actually loaded into Secrets Manager and the endpoint is reachable.**

**Decisions confirmed 2026-07-21** (owner asked when ambiguous, per the standing directive):
- **Infra was found fully torn down** at the start of this phase (all 3 Phase 0 stacks + the API-keys secret gone from the account) despite the plan marking Phase 0 deployed/verified. Owner confirmed this was expected (cost management between sessions) and asked for a redeploy before continuing — done; see `infra/README.md`.
- **Real USDA data-mapping gaps** (`addedSugarG` only exists on Branded Foods; the 3 boolean flags have no structured USDA field at all): owner chose "Branded Foods only + ingredient-text keyword heuristic" among 3 options offered (the alternatives being flags-always-false, or excluding incomplete foods from results entirely). Accepted tradeoff: real false-negative risk on a flag that can produce "conflict". See `app/README.md` "Phase 6 notes" and `backend/src/services/ingredientFlags.ts`.
- **Bedrock Guardrails wording**: owner chose to have Claude Code draft the two denied-topic definitions for review, rather than supplying/sourcing the exact language themselves. Treat as a first draft to red-team before Phase 7, not a final legal-reviewed policy — the PRD calls for a healthcare regulatory attorney review before public launch regardless.
- **USDA key reload**: owner ran the `put-secret-value` command themselves via `!` to keep the raw key out of chat, though in practice the value ended up in the session transcript anyway (pasted as a plain message rather than executed) — Claude Code ran it instead of asking for a redo, since the marginal exposure was already the same either way.
- **Real provider not wired in as the app's default yet** — built, unit-tested, and verified end-to-end (including against the live deployed AWS resources), but `AddLogEntryScreen.tsx` still uses the Phase 3 mock. This is flagged as a separate, still-open decision (see chat) since real USDA search results are enough of a UX change (much larger result set, inconsistent Branded-Food naming/capitalization, some sparse nutrient panels) to warrant its own product call, not a silent flip alongside the backend work.

### Acceptance criteria
- [x] Lambda retrieves keys from Secrets Manager at runtime — no keys in code or committed env files — `backend/src/services/secrets.ts`, cached per warm container; verified live (real 200 responses from `/usda/*` routes after the real key was loaded, real 403/upstream-error behavior before).
- [x] API Gateway endpoint reachable only via a valid Cognito-issued temporary credential, not a static client-side key — verified both directions: an unsigned request returns 403 (checked via plain `curl` and inside the client verification script), and a real SigV4-signed request using real Cognito-issued temporary credentials (via `app/src/providers/real/cognitoCredentials.ts` + `signedFetch.ts`) returns 200.
- [x] Real USDA FDC integration behind the Phase 3 `NutrientDataProvider` interface, verified against at least 5 real lookups — `app/src/providers/real/RealNutrientDataProvider.ts`; verified via 1 real search (25 results) + 5 real food-detail lookups at the backend layer, plus a full client-side end-to-end run through the actual Cognito+SigV4+provider code path.
- [x] Bedrock Guardrails configuration exists and is testable, even before Phase 7 wires it to a live prompt — `infra/lib/guardrails-stack.ts`; verified via `aws bedrock-runtime apply-guardrail` against both denied-topic examples (correctly blocked) and a benign grounded-fact control phrase (correctly not blocked).

**Correction (found during Phase 8, 2026-07-21):** the Cognito+SigV4 verification above was run via a standalone Node script, which never exercises Metro's actual module resolution — it missed a real bundling/runtime incompatibility between `@aws-sdk/client-cognito-identity` and `@aws-sdk/core` that broke every real network call (`/explain` included) on an actual iOS simulator build. Fixed in Phase 8 by replacing the SDK client with two plain `fetch` calls; see `app/README.md` "Phase 8 notes" for the full diagnostic trail.

### Open follow-up — not yet scheduled to a phase
- [ ] **Decide when/how to wire `RealNutrientDataProvider` as `AddLogEntryScreen`'s active provider.** Owner's explicit call (2026-07-21): leave the Phase 3 mock as the default for now rather than swap silently, but track this so it doesn't get lost — real Branded-Food search is a genuine UX change from Phase 5's curated, guaranteed-evaluable 12-food catalog (a much larger result set, inconsistent Branded-Food naming/capitalization, some sparse nutrient panels even within Branded Foods), and deserves its own product look (loading/error states for real network latency, possibly a curation/filtering pass) rather than a flip alongside backend infra work.

---

## [x] Phase 7: LLM Explanations

**User stories**: 3

### What to build

Wire the Phase 3/5 computed facts into a Bedrock call (via the Phase 6 backend) generating the natural-language explanation. Stub this behind an `ExplanationProvider` interface with a canned-response mock, usable before Bedrock model access is confirmed live (Phase 0's manual step) — swap to the real Bedrock-backed implementation once the owner confirms model access is enabled.

**Decisions confirmed 2026-07-21** (owner asked when ambiguous, per the standing directive):
- **Model:** Claude Haiku 4.5, per the PRD's cost-sensitivity emphasis — narration here is short/templated-in-spirit, not open-ended reasoning that would need Sonnet.
- **Trigger pattern:** automatic on view, cached per exact request — matches the design guide's mockups (narration reads as always-present).
- **Failure fallback:** silent — Recipe Detail shows only the existing facts; Tracker falls back to the Phase 5 template recap. Never a blank box or a visible error state.
- **UI integration:** narration sits alongside the existing raw per-rule facts, never replacing them.
- Unlike Phase 6's `RealNutrientDataProvider`, the real `ExplanationProvider` **is** wired in as the app's default — this phase's own gating condition ("swap once Bedrock model access is confirmed") was already satisfied in Phase 0, and the confirmed decisions above describe live behavior, not an opt-in stub.
- **A real AWS account regression was hit and resolved along the way:** `InvokeModel` failed account-wide with an AWS Marketplace subscription error, even with full-admin IAM credentials, despite Phase 0 having verified this exact model live on 2026-07-19. Resolved by the owner invoking Claude Haiku 4.5 once via the Bedrock console Playground — see `app/README.md` "Phase 7 notes" for the full diagnostic trail (this was not a Lambda IAM policy gap).

### Acceptance criteria
- [x] `ExplanationProvider` interface defined; mock returns realistic canned explanations that reference the specific input facts (not generic text) — `app/src/providers/ExplanationProvider.ts` / `mock/MockExplanationProvider.ts`, verified via `MockExplanationProvider.test.ts`.
- [x] Real Bedrock implementation: 100% of numeric claims in generated output trace to a value passed into the prompt (grounding test harness per the PRD's evaluation strategy) — `app/src/engine/groundingCheck.ts`, unit tested and wired as a runtime safety net in `RealExplanationProvider` (not just a test-time tool); a failed grounding check falls back silently, same as any other failure.
- [x] Explanation UI integrated into recipe detail and tracker views — `RecipeDetailScreen.tsx`/`TrackerScreen.tsx`, verified via component tests covering both the success and silent-fallback paths.
- [x] Guardrails verified against a red-team prompt set attempting diagnostic/treatment claims — target 0% bypass, per the PRD — verified live via `aws bedrock-runtime apply-guardrail` against both denied topics' example prompts (100% correctly blocked) and multiple benign grounded-fact control phrases (correctly not blocked). See `app/README.md` "Phase 7 notes" for a known, separate precision characteristic (occasional false-positive blocks on hypertension/sodium-caution narration specifically) — a different axis from bypass rate, and handled correctly by the silent-fallback design either way.

---

## [x] Phase 8: LLM Conversational Meal Suggestion

**User stories**: 5

### What to build

Chat-style input UI. Backend orchestration: take the free-text query plus the user's active conditions/preferences, pre-filter recipe candidates via the Phase 3 evaluator, then use Bedrock (via the Phase 7 provider) to select and narrate the best-fit suggestions from that pre-filtered set only — never a freely generated dish outside the recipe corpus.

**Decisions confirmed 2026-07-21** (owner asked when ambiguous, per the standing directive):
- **Entry point:** the design guide ties meal suggestions to the Planner tab's weekly-grid "suggestion sheet," but that grid/sheet UI was never built in any numbered phase (Planner is still a Phase-1 placeholder screen). Owner chose a button on the Cookbook tab ("Ask for a suggestion") that opens a modal, rather than building the full Planner grid/sheet or adding a 6th tab (the design guide's confirmed 5-tab IA says not to deviate without checking in).
- **Conversation mode:** single-turn — one free-text query in, one set of grounded suggestions out, no conversation history/state. Matches the PRD's own Story 5 example exactly.
- **Preference pre-filter scope:** the recipe corpus had no allergy/dietary-pattern/equipment/time tags at all (a real gap flagged back in Phase 2's food-preferences addendum). Owner chose to close this now — all 15 seed recipes were hand-tagged (`dietaryPatterns`/`allergens`/`timeBand`/`equipment` on `Recipe`, reusing the exact enums from `content/foodPreferenceOptions.ts`) rather than pre-filtering on condition-fit alone.
- **Model:** Claude Haiku 4.5, same as Phase 7 and for the same reason (cost-sensitive per the PRD; picking/narrating from an already-filtered candidate list is still a narrow task).

**Engineering-judgment scoping, not asked about individually** (follows directly from the decisions above): `engine/mealSuggestionFilter.ts` hard-excludes on condition **conflict** (not caution — a caution recipe is still safe to suggest with an honest caveat), dietary-pattern mismatch, a selected allergen, or a disliked-ingredient substring match; `cookingTimePreference`/`equipment` are deliberately soft signals (passed to the LLM as context, never a hard filter) since hard-filtering every preference simultaneously against a fixed 15-recipe corpus risks an empty candidate set. See `app/README.md` "Phase 8 notes" for the full per-recipe tagging rationale and the client+server two-layer grounding-by-id check (this phase's equivalent of Phase 7's numeric grounding check).

### Acceptance criteria
- [x] Conversational responses only ever surface recipes that exist in the Phase 4 corpus, never a fabricated one — enforced by a two-layer grounding-by-id check (`backend/src/services/bedrockSuggest.ts` server-side, `app/src/engine/recipeGroundingCheck.ts` client-side), both throwing rather than substituting/dropping on any id outside the exact candidate list sent, same "two independent safety nets" posture as Phase 7's guardrail + grounding check.
- [x] Condition-fit pre-filtering happens before the LLM call, not after — `engine/mealSuggestionFilter.ts` runs entirely client-side (no user condition/preference data ever reaches the backend, consistent with the architecture's "backend never sees medical history" constraint) before `MealSuggestionChatScreen` calls `RealMealSuggestionProvider.suggest`.

---

## [x] Phase 9: Symptom-to-Nutrient Correlation + Red-Flag Routing

**User stories**: 6 (completion)

### What to build

Wire the symptom log (Phase 2) and tracked intake (Phase 5) into the deterministic engine (Phase 3) to check the nutrient floors associated with each logged symptom, using the bundled symptom-nutrient mapping JSON (28-symptom library, per the PRD). Use the Phase 7 explanation provider to narrate results in strict correlation-only language. Implement the hard-coded red-flag path — excessive thirst/frequent urination, unexplained rapid weight loss — that bypasses the nutrient-correlation note entirely and returns a direct clinician-referral response instead.

**Decisions confirmed 2026-07-21** (owner asked when ambiguous, per the standing directive):
- **Nutrient coverage:** only ~8 of the PRD's ~20 named symptom-nutrient pairs had a real `NutrientProfile` field before this phase. Owner chose to extend `NutrientProfile` now (11 new fields: zinc, biotin, vitamins A/C/K/B12/B6, folate, magnesium, riboflavin, niacin) rather than mark most symptoms `requiresData` — a materially bigger lift (all 12 mock foods + 15 seed recipes backfilled with realistic per-item estimates, the DRI reference table extended, the USDA nutrient-number map extended) but it means the mapping table has a real computed fact for nearly every PRD row. One deliberate exception: "fluids" (chronic constipation) stays `requiresData` — a food's own water content isn't a meaningful proxy for the user's separate hydration habits, so no field was added for it.
- **UI placement:** no new screen — a "highlighted row" in the Tracker's existing micronutrient grid, exactly matching the design guide's own stated intent for this feature, plus a short "Symptom notes" text box.
- **Red-flag UI:** a persistent banner on the Tracker screen (the design guide's reserved Alert/caution banner component), shown whenever a red-flag symptom is currently logged, always primary/never paired with a nutrient note for that same symptom (enforced by construction — a red-flag symptom's mapping entry carries no nutrient rules at all).
- **Narration approach — revised after live testing:** initially shipped with real LLM narration via `ExplanationProvider`, accepting an expected-higher Guardrail fallback rate. Live testing against the deployed Guardrail then measured that rate directly (~80% blocked) and found the block was structural — any output mentioning a symptom and its nutrient together got blocked on topical proximity alone, regardless of phrasing, confirmed by narrowing the Guardrail topic's own definition and even removing its examples entirely with zero change in behavior. Owner's follow-up call: replace the LLM call with a deterministic template (`buildSymptomCorrelationNote`) rather than keep paying for a ~20%-successful call whose entire value-add (phrasing polish) is secondary to information the grid already shows in full. See app/README.md "Phase 9 notes" for the complete testing trail.

### Acceptance criteria
- [x] Symptom-nutrient mapping table implemented as bundled JSON, covering all 28 symptoms from the PRD — `content/symptom-nutrient-mapping.json`, 29 entries (27 regular + 2 red-flag, same count as symptom-library.json), verified by a dedicated content-integrity test (`content/__tests__/symptomNutrientMapping.test.ts`) that every symptom joins, every referenced nutrient resolves, and red-flag/non-red-flag shape invariants hold.
- [x] Red-flag symptoms always trigger the direct clinician-referral response, never a nutrient correlation note — enforced structurally (red-flag mapping entries have empty `nutrientRules`), not by a runtime branch that could be gotten wrong; `engine/symptomCorrelation.ts` routes them to a separate `redFlags` array entirely, and `RedFlagBanner` renders from that array alone.
- [x] All non-red-flag symptom outputs use correlation-only language, verified against Guardrails (no causal claims) — verified live via `apply-guardrail` (see app/README.md "Phase 9 notes" for the full trail); the LLM-narration approach originally built for this AC was replaced by a deterministic template (`buildSymptomCorrelationNote`) as a direct result of that verification, since the Guardrail testing showed no LLM output could reliably satisfy this AC at an acceptable cost/success ratio — the template guarantees compliant, correlation-only, clinician-referral-including wording by construction, with nothing to verify against a live Guardrail at all.

---

## [x] Phase 10: Settings, Data Export, HSA/FSA Doc, Local Backup

**User stories**: supports the PRD's local-data-loss risk mitigation

### What to build

Settings screen (condition/symptom management if not fully covered by Phase 2, app preferences). A local data export-to-file feature, mitigating the "no cloud backup in v1" risk flagged in the PRD. A downloadable HSA/FSA superbill/Letter-of-Medical-Necessity template.

**Decisions confirmed 2026-07-21** (owner asked when ambiguous, per the standing directive):
- **Settings AC was already satisfied before this phase started:** Phase 2 already built full condition/symptom/food-preference/notification editing under the Settings tab (reusing the onboarding wizard components, per the design guide's own instruction). No new "app preferences" concept was identified beyond what Phase 2 already covers, so nothing further was added there.
- **Export scope:** all local data (conditions, symptoms, food/notification preferences, and full tracker history — not date-windowed), not just the 3 things the AC literally names. A backup that silently dropped preferences wouldn't actually restore a user's full setup.
- **HSA/FSA content:** a Letter of Medical Necessity template only, not a traditional superbill — this app performs no billable medical procedures and has no CPT/ICD-10 codes to issue, so a superbill doesn't map onto anything real here. The LMN is Claude Code's draft, not owner- or attorney-supplied, same "first draft, needs real review before this is final" status as condition-rules.json and the Bedrock Guardrail wording.
- **Delivery:** both the export and the LMN leave the device via the native share sheet (`expo-sharing` + `expo-file-system`) as plain JSON/text — no PDF generation, no new rendering dependency. The LMN is shown as readable in-app text first (with the disclaimer directly above it) before the user shares it, since unlike the export (the user's own data, to their own storage/apps), this document is meant for a third party (their doctor).

### Acceptance criteria
- [x] User can export all local data to a file and confirm it contains conditions, symptoms, and tracker history — `data/exportData.ts`'s `buildLocalDataExport` (real WatermelonDB round-trip tested) assembles all 5 local data sources; `data/exportToFile.ts` writes it as JSON and opens the share sheet, triggered from a new "Export my data" button on `SettingsScreen`.
- [x] HSA/FSA template is downloadable/shareable from within the app — `content/hsaFsaLetterTemplate.ts`'s `buildHsaFsaLetterText` (pure, unit-tested) generates the letter text, pre-filled with the user's real active condition names; `HsaFsaLetterScreen` (new Settings sub-screen) shows it with a mandatory disclaimer above and a "Share" button.
- [x] Settings screen supports condition/symptom edits and basic app preferences — already true going into this phase (Phase 2); unchanged here.

---

## [x] Phase 11: Weekly Meal Planner (Grid, Suggestion Sheet, Favoriting)

**User stories**: extends Story 5 (meal suggestions) to the design guide's originally-intended entry point. No PRD story covers the grid/favoriting mechanics directly — like Phases 8–10's UI decisions, this phase is driven by the design guide (§1.2, §1.4), not a numbered PRD story.

**Why this phase exists:** the design guide's §1.2 describes the Planner tab as a 7-day × 4-slot grid and names it the app's home screen, but this was never one of the original 10 numbered phases — flagged explicitly in Phase 4's, Phase 8's, and now this note's own scoping sections rather than silently built or silently dropped. Phase 1 shipped `PlannerScreen` as a placeholder ("lands in a later phase") and Phase 8 deliberately routed meal suggestions through a Cookbook modal instead of building this grid. This phase is that later phase.

### What to build

The core design-guide §1.2 planner: a real 7×4 weekly grid replacing the Phase 1 placeholder, a per-slot suggestion sheet reusing Phase 8's suggestion engine, and recipe favoriting (a real gap since Phase 4 — Cookbook has never had a save/favorite action, only full-corpus search). This is the load-bearing half of the full design-guide feature set — a fully usable planner (see the grid, fill slots one at a time, favorite recipes) — with the accelerated/batch and grocery-list layers split out to **Phase 12**, since both of those depend on this phase's grid, `planned_meals` table, and suggestion engine already existing, not the other way around.

**Decisions confirmed 2026-07-21** (owner asked when ambiguous, per the standing directive):
- **Split into two phases, not one:** originally scoped as a single Phase 11 covering the full design-guide feature set (grid + sheet + favoriting + rapid-fire mode + shopping list). Owner asked to break it into two logical phases instead — this phase is the self-contained core; Phase 12 (below) is the two dependent features layered on top.
- **Favoriting, built now, not deferred:** the suggestion sheet's design-guide spec includes a "pick from Cookbook" tab, which has no meaning without real favoriting. Rather than drop that tab (Phase 4's original workaround for this exact gap), build a minimal `favorite_recipes` table + heart/bookmark toggle now, and rewrite `CookbookScreen` to list real favorited recipes instead of its current placeholder text.

**Engineering-judgment scoping** (follows from the confirmed decisions above, not asked about individually):
- **Grid direction — forward, not the Tracker's backward window:** Tracker's rolling week ends today (reviewing what already happened); the Planner's rolling week starts today and runs 6 days forward (scheduling what hasn't happened yet). Same "rolling window, not calendar week" convention as Phase 5's tracker, opposite direction because planning and reviewing are opposite in time by definition.
- **New table, `planned_meals`:** one row per filled `(planned_date, meal_slot)` pair — `planned_date` (indexed, day-granularity string, matching `food_log`'s day-level semantics), `meal_slot`, `recipe_id`, `created_at`/`updated_at`. Re-planning an already-filled slot overwrites that slot's row rather than stacking history — a plan is current-state, not a log (that distinction, and its `food_log` counterpart, is the design guide's own §1.3 framing).
- **New table, `favorite_recipes`:** `recipe_id` (indexed) + `created_at` only — a toggle, not a rated/annotated save.
- **No new UI dependency for the "sheet":** the design guide calls for a bottom sheet; this app has no bottom-sheet library (`@gorhom/bottom-sheet` + reanimated + gesture-handler aren't installed and no prior phase pulled them in). Reuse the existing React Navigation modal-presentation pattern already established for `MealSuggestionChatScreen` (Phase 8) instead of adding a new native dependency for a v1 sheet — revisit if the modal's fixed-full-screen feel turns out to matter once it's actually in front of a user.
- **Suggestion-sheet paths:** (a) LLM suggestions — Phase 8's `filterCandidateRecipes` + `RealMealSuggestionProvider`, with an added hard filter on the slot's own meal type (breakfast/lunch/dinner/snack) before candidates reach the LLM; (b) search directly — reuses the existing `RecipeListScreen` in a "picking for this slot" mode; (c) pick from Cookbook — lists `favorite_recipes`.
- **Favoriting surfaces:** heart/bookmark toggle added to every existing recipe-card surface (Recipe Detail, Recipe List, Meal Suggestion Chat's result cards, the new planner sheet) — one shared toggle affordance, not a one-off per screen.
- **Cookbook-priority signal in suggestions:** per the design guide's §1.4 "you've saved this before" — favorited candidates are sorted ahead of non-favorited ones before the (already condition-filtered) candidate list reaches the LLM. A sort-priority boost only, no ranking model, per the design guide's own "no ML required for MVP" line.
- **No recipe images**, here as everywhere else in the app so far (Recipe Detail/List/Meal-Suggestion cards are all text-only despite the design guide calling for thumbnails) — an already-accepted, standing deviation, not reopened by this phase.

### Acceptance criteria
- [x] Planner tab shows a real 7×4 grid (today + next 6 days × Breakfast/Lunch/Dinner/Snack), replacing the Phase 1 placeholder screen — `PlannerScreen.tsx`; presented as a horizontal day-strip over that day's 4 slots rather than a literal 28-cell table (an engineering-judgment layout call for phone-width screens, all 28 cells still addressable). Verified via `PlannerScreen.test.tsx` and a `RootNavigator.test.tsx` end-to-end case.
- [x] Tapping an empty slot opens a suggestion sheet with all three paths: LLM-narrated suggestions (Phase 8 engine, hard-filtered to the slot's meal type), search directly (full recipe corpus), and pick from Cookbook (favorited recipes) — `PlannerSuggestionSheetScreen.tsx`, a root-level modal; `mealSuggestionFilter.ts`'s `filterCandidateRecipes` gained an optional `mealType` hard-filter param for this.
- [x] Accepting a suggestion or picking a recipe fills the slot, persisted in the new `planned_meals` table, and the grid reflects it immediately with a compact card (recipe name, meal type, condition-fit pill reusing the Phase 3 evaluator) — `data/plannedMeals.ts`'s `setPlannedMeal` (upsert on `(planned_date, meal_slot)`); `PlannerScreen` refetches on focus, same convention as `TrackerScreen`.
- [x] A recipe can be favorited/unfavorited from every recipe-card surface in the app, backed by the new `favorite_recipes` table; `CookbookScreen` lists actual favorited recipes instead of its current placeholder text — `data/favoriteRecipes.ts` + a shared `FavoriteToggle` component wired into Recipe Detail, Recipe List, Meal Suggestion Chat's result cards, and the new Planner sheet.
- [x] Favorited recipes are sorted ahead of non-favorited ones in LLM meal suggestions (both the per-slot sheet and Cookbook's existing "Ask for a suggestion"), without excluding non-favorited candidates from consideration — `mealSuggestionFilter.ts`'s new `rankFavoritesFirst` (a stable sort-priority boost, no ranking model), applied in both `MealSuggestionChatScreen` and `PlannerSuggestionSheetScreen`.
- [x] All new local writes (`planned_meals`, `favorite_recipes`) covered by the same real-WatermelonDB-round-trip test convention already used for every other `data/` table — `plannedMeals.test.ts`, `favoriteRecipes.test.ts`.

**Bonus fix found while building this phase:** `MealSuggestionChatScreen`'s result cards had the same bare-colored-status-text-on-light-background contrast issue just fixed on Recipe Detail (STATUS_COLOR text with no tinted pill wrapper). Fixed the same way here and in the new Planner sheet/grid, rather than introducing a third instance of the same bug.

### Open follow-up — not yet scheduled to a phase
- [ ] **The Planner suggestion sheet's "search directly" path switches tabs to Cookbook and back** (`navigation.navigate('Main', { screen: 'Cookbook', params: { screen: 'RecipeList', ... } })`, then back to `Main`/`Planner` on pick) rather than staying within the modal — reuses `RecipeListScreen` exactly as scoped, but the tab-switch is a slightly different feel than the rest of the sheet's in-place tabs. Revisit only if it reads as jarring once actually in front of a user.

---

## [ ] Phase 12: Whole-Week Rapid Planning + Shopping List

**User stories**: same design-guide basis as Phase 11 (§1.2) — no dedicated PRD story.

**Why this phase is separate from Phase 11:** both features here are accelerants/derivatives layered on top of a planner that already works — rapid-fire mode is a batch variant of Phase 11's own per-slot suggestion flow, and the shopping list summarizes whatever Phase 11's grid already has filled in. Neither is meaningful before Phase 11's grid, `planned_meals` table, and suggestion engine exist; splitting them out keeps Phase 11 a self-contained, shippable slice instead of one that can't land without also finishing these two.

### What to build

A "Plan my week" rapid-fire mode that fills all remaining empty slots quickly (accept/skip through one top suggestion at a time, rather than opening the full per-slot sheet for each), and a "Generate shopping list" action that consolidates ingredients across every currently-planned recipe for the visible week.

**Engineering-judgment scoping:**
- **Rapid-fire mode** reuses Phase 11's exact suggestion engine (`filterCandidateRecipes` + `RealMealSuggestionProvider`, same per-slot meal-type filter, same favorited-first sort) but surfaces only the single top-ranked candidate per empty slot with Accept/Skip actions, advancing automatically — no sheet, no search/Cookbook tabs, by design (the point is speed through all 28 slots, not per-slot browsing).
- **Shopping list requires restructuring `Recipe.ingredients`:** today `ingredients` is `string[]` of free-text lines (e.g. `"2 cups spinach"`) — there is no quantity/unit/category structure to sum or group by, and this app's existing precedent (Phase 5's "no free-text nutrient guessing," Phase 6's real-data-only stance) argues against regex-guessing quantities out of free text for something users will shop from. Restructure to `{ name: string; quantity: number; unit: string; category: GroceryCategory }[]` and re-author all 15 seed recipes into the new shape (comparable lift to Phase 8's per-recipe dietary/allergen tagging pass) — "Generate shopping list" sums by `name`+`unit` across every filled slot in the visible week and groups by `category` (produce/protein/dairy/pantry/etc.) with checkboxes, per the design guide.

### Acceptance criteria
- [ ] A "Plan my week" rapid-fire mode (prominent CTA in the grid's empty/partial state) presents one top suggestion per remaining empty slot in sequence with Accept/Skip, advancing automatically until all 28 slots are handled or the user exits early.
- [ ] A "Generate shopping list" action, available once at least one slot is filled for the visible week, consolidates ingredients across every filled slot — summed by quantity+unit, grouped by grocery category, with checkboxes — backed by the restructured `Recipe.ingredients` shape (all 15 seed recipes re-authored).
- [ ] Restructuring `Recipe.ingredients` does not regress any existing screen that renders ingredients as plain text (Recipe Detail's ingredient list) — those surfaces render the new structured shape's `name`(+ quantity/unit) instead, verified by the existing `RecipeDetailScreen` test suite still passing.

---

## [x] Phase 13: USDA Snapshot Serving via EFS (fix the cold-start timeout)

**User stories**: none directly — this is backend infrastructure work with no dedicated PRD story, same status as Phase 11/12's design-guide-only basis.

**Why this phase exists:** the USDA nutrient snapshot pipeline (Branded Foods + Foundation Foods + SR Legacy ingested into a local SQLite/FTS5 file, uploaded to S3) was fully built and deployed prior to this phase, but the real ~1.0GB snapshot doesn't download-and-open within Lambda's request timeout on a cold start — confirmed live (2026-07-22) even at Lambda's 10240MB memory maximum, which conclusively ruled out memory/CPU as the bottleneck. Parked with `RealNutrientDataProvider` running on the live FoodData Central API as the interim (and still current) default — see `backend/README.md`'s "Phase 13" section for the full incident writeup. This phase is the actual fix.

### What to build

Serve the snapshot from an EFS-mounted file instead of downloading it from S3 into `/tmp` on every cold start — no per-request transfer at all, `node:sqlite` keeps reading it exactly as `usdaSnapshotStore.ts` already does today. Split into two Lambda functions rather than VPC-attaching the existing one:

- A new **snapshot-reader Lambda**: VPC-attached with an EFS mount, no internet egress of any kind (it only ever reads the local mounted file) — so it needs no NAT Gateway.
- The existing **`diet-app-api-handler`** stays exactly as it is today (no VPC, normal internet access) for the live-USDA-API fallback, Bedrock, everything else — when it wants a snapshot lookup, it synchronously invokes the snapshot-reader Lambda instead of reading a local file itself, catching any failure and falling back to the live API exactly as `usdaClient.ts` does today.

Infra additions (`infra/lib/backend-stack.ts`): a minimal VPC (this app has none today), a Regional (multi-AZ) EFS filesystem + mount targets + access point, the second Lambda function + its own execution role, and an IAM grant so the api-handler can invoke it. The existing local-ingestion-then-upload-to-S3 script (`ingestUsdaFoodSnapshot.ts`) stays unchanged; add one new occasional step to the runbook (`infra/README.md`) to sync a freshly-built snapshot from S3 onto the EFS filesystem after each re-ingest — not a per-request operation, only needed when the snapshot itself is rebuilt.

**Build-time decisions confirmed (owner asked directly, 2026-07-23):** (1) the snapshot-reader Lambda handles both `search`/`detail` *and* the S3→EFS `sync` operation itself, rather than a third dedicated sync Lambda — less infrastructure to maintain for an operation that runs a couple times a year, sized (1769MB/5min) for `sync`'s needs without costing anything extra on the fast, common search/detail path (Lambda bills by GB-seconds consumed, not allocated). (2) Regional/multi-AZ EFS over the cheaper-but-single-AZ "One Zone" storage class — the cost delta at this snapshot's size is cents/month either way, so multi-AZ redundancy is free to keep.

### Decisions confirmed (owner asked directly, since this was a genuine architectural fork)

- **EFS chosen over DynamoDB, RDS/Aurora, OpenSearch, S3 HTTP-range-reads, and Provisioned Concurrency** — all evaluated against a **$3/month-per-user cost ceiling at daily-use volume** and a target of sub-5-second responses even at this app's (low) peak concurrency.
  - **RDS/Aurora (any provisioned tier), OpenSearch (including "Serverless"), and Provisioned Concurrency** were ruled out on cost alone — each has a fixed monthly floor (RDS's cheapest instance and OpenSearch Serverless's minimum OCU allocation both land well north of the entire per-user budget) that doesn't care how little the app is actually used.
  - **DynamoDB** (a hand-built inverted-index search) is genuinely cost-viable (on-demand pricing has no floor) and would eliminate cold-file-load risk by construction, but was rejected because it means discarding the already-built, already-tested FTS5 full-text search (real relevance ranking, phrase/prefix matching) and replacing it with a simplified reimplementation — a real, hard-to-fully-validate search-*quality* regression risk in exchange for a speed fix, which undercuts the actual reason the snapshot pipeline exists (richer search over the 2M-food corpus, not just faster search).
  - **S3 HTTP-range-reads (a WASM SQLite VFS reading page-by-page, never downloading the whole file)** is the architecturally "purest" fix for the diagnosed bottleneck and would also be cheap, but was rejected as the first move because it's unproven for this stack: `node:sqlite`'s native binding has no pluggable VFS (would require switching to a WASM SQLite runtime), and every real-world example of this pattern is a browser client with a persistent HTTP cache, not a cold Lambda invocation making fresh requests every time — confidence without a real timed prototype is genuinely lower than EFS's.
  - **The one real cost trap identified and designed around:** VPC-attaching a single Lambda that also needs public internet access (for the live-API fallback) forces a NAT Gateway, which has a flat ~$32-45/month charge regardless of traffic — 10x+ the entire per-user budget on its own. The two-Lambda split avoids this entirely: the EFS-attached Lambda never needs internet egress, so it needs no NAT Gateway, and the existing api-handler keeps its current non-VPC internet access unchanged.
- **The pre-existing "time the S3 download vs. the SQLite open" diagnostic was never run** and is no longer a blocking prerequisite (EFS sidesteps the S3-transfer question entirely, whichever half of the 28 seconds it turns out to have been), but doing it during this phase's build-out is still worthwhile context for confirming how much of a win this actually is.

### Acceptance criteria
- [x] A cold search request against the real ~1.0GB snapshot (all three data sources) completes in under 5 seconds, verified live against the real deployed API and real S3/EFS data — not simulated, not just unit tests (which mock the snapshot as a small fixture file and wouldn't catch this class of bug, same lesson as the original incident). **Verified 2026-07-23: 2730ms fully cold end-to-end** (both Lambdas forced cold) against the real 2,008,178-food snapshot — see `backend/README.md`'s "Phase 13" section for the full CloudWatch breakdown.
- [x] The live-USDA-API fallback path (`usdaClient.ts`'s existing snapshot-then-live-fallback logic) still works unchanged when the snapshot-reader Lambda is unreachable or errors — same "never a broken search" posture as every other failure-handling decision in this app. **Verified live 2026-07-23**: temporarily pointed `apiHandler`'s `USDA_SNAPSHOT_READER_FUNCTION_NAME` at a nonexistent function and confirmed search still returned real (visibly different, sparser-nutrient) results straight from FoodData Central, then restored the correct value and confirmed snapshot results returned again.
- [x] No NAT Gateway (or other always-on fixed-cost resource) is provisioned — verified by reviewing the `cdk diff` output before deploy, not just assumed from the design. **Confirmed**: zero `AWS::EC2::NatGateway` in the change set; only a free S3 Gateway VPC Endpoint.
- [x] The ingestion runbook (`backend/README.md`/`infra/README.md`) documents the new "sync snapshot from S3 to EFS" step alongside the existing build-and-upload steps.

---

## [x] Phase 14: Gamification System (Badges, Streaks, XP/Levels)

**User stories**: PRD Story 7 (added alongside this phase — no prior PRD story covered gamification; the design guide's §1.5/§1.7/§3 fully specced the feature ahead of any PRD story, same "design-guide-driven" basis Phases 8/11 were built on before their PRD stories caught up).

**Why this phase exists:** the design guide chose a "full progression system" gamification depth from the start and gives it a dedicated bottom tab (§1.5) and a full mechanics spec (§3), but `ProgressScreen` has been a placeholder since Phase 1 ("Level/XP, streaks, and the badge case land in a later phase"). Phase 5's Tracker build explicitly flagged the design guide's streak/badge tie-in as deferred "because it depends on the Progress tab's gamification system, which isn't part of any of the plan's numbered phases yet." This phase is that later phase.

### What to build

The full design-guide §3 system — badges, streaks, levels/XP — surfaced on a real Progress tab, plus (owner-confirmed 2026-07-23) a small streak/badge tie-in on the existing Tracker summary panel, closing the gap Phase 5 deferred.

**Data model — only one new table, deliberately:**
- **New table, `earned_badges` (schema v7):** `badge_id` (indexed) + `earned_at`. One row per earned badge, at most once each — badges are "permanent once earned" per the design guide, so they're the one piece of gamification state that must be a stored fact rather than a live computation (a user's streak can later break without un-earning a badge they already got for having it).
- **Streaks, XP, and level are *not* stored** — computed live, at render time, from data that already exists (`food_log`, `planned_meals`, `favorite_recipes`, `earned_badges`, and the Phase 3 evaluator's conflict output). This matches the pattern every other domain-logic computation in this app already follows (`engine/aggregate.ts`, `engine/symptomCorrelation.ts`: pure functions over local tables, nothing duplicated) and sidesteps the classic gamification-system bug class of a stored XP/streak counter drifting from the facts it's supposed to represent.

**New engine file, `app/src/engine/gamification.ts`** (pure functions, same style as the rest of `engine/`):
- `BADGE_DEFINITIONS` — the 7 MVP badges below, each with a pure eligibility check against current local data.
- `evaluateBadgeEligibility(...)` — returns which defined badges are newly met but not yet in `earned_badges`; run on Progress-tab focus and after the actions each badge depends on (a tracker log, a slot filled, a recipe favorited), same "refetch on focus" convention `PlannerScreen`/`TrackerScreen` already use, so no background job/scheduler is needed.
- `computeDailyTrackingStreak(...)` / `computeWeeklyFullPlanStreak(...)` — consecutive-day/week counts with the streak-freeze tolerance below baked directly into the count, not tracked as separate state.
- `computeXpTotal(...)` / `computeLevel(xpTotal)` — pure sum and threshold lookup, both driven by the fixed tables below.

**MVP badge list (7 — the design guide's non-condition-specific set):** "First Week Planned" (first week with all 28 `planned_meals` slots filled), "Full Plate" (4 fully-planned weeks, not necessarily consecutive), "Logged In" (first `food_log` row ever), "7-Day Tracker" (7-day daily tracking streak reached), "Cookbook Started" (first `favorite_recipes` row), "Recipe Collector" (25 favorited recipes), "Multi-Condition Master" (a fully-planned week with 3+ active conditions and zero unresolved conflicts across that week's planned recipes, reusing the Phase 3 evaluator's existing conflict output — no new medical logic).

**Progress tab (`ProgressScreen.tsx`, replacing the Phase 1 placeholder):** level/XP bar, the two active streaks, and a badge case showing all 7 MVP badges — earned ones with their earned date, unearned ones locked/silhouetted (per the design guide's explicit "forward motivation without being discouraging" framing).

**Tracker tie-in (owner-confirmed 2026-07-23):** a small streak/badge indicator added to `TrackerScreen`'s existing summary panel, alongside the Phase 5 consistency stat and LLM recap — the design guide's §1.3 line ("a visual tie-in to streak/badge progress... so the summary panel, the LLM recap, and gamification progress read as one connected system") built now that there's a real system to tie into.

### Decisions confirmed (owner asked when ambiguous, per the standing directive)
- **Include the Tracker-panel tie-in in this phase**, not deferred further — see "Why this phase exists" above.

### Engineering-judgment scoping (follows from the confirmed decision and existing app conventions, not asked about individually)
- **Badges stored, streaks/XP/level computed live** — reasoning above; keeps this phase's only schema change to one small table.
- **Condition-specific badges (e.g., "Sodium Savvy") are explicitly out of scope**, deferred alongside the RD-reviewed condition-rules expansion the design guide itself ties them to ("expand this list with the contracted RD's input once the condition-rules table is finalized") — the 7-badge list above is the full MVP set.
- **XP amounts** (design guide leaves these as unquantified "small/medium/large"): small = 10 XP (planning a slot, logging a tracked meal), medium = 25 XP (completing a fully-planned week, reaching a streak milestone), large = 50 XP (earning a badge) — same "engineering-estimated, not fabricated" standard already used for seed nutrient values elsewhere in this app; trivially retunable later since nothing else depends on the exact numbers.
- **Level curve:** a triangular-number threshold (each level costs 100 XP more than the last to reach: level 2 at 100 XP, level 3 at 300, level 4 at 600, ...) — a standard, easy-to-explain curve, uncapped (levels are cosmetic-only per the design guide, so there's no reason to cap them).
- **Streak-freeze mechanic implemented as built-in tolerance, not a spendable inventory item:** the design guide's "allow a small number of freezes (e.g., 1-2 per month)" is implemented as `computeDailyTrackingStreak`/`computeWeeklyFullPlanStreak` simply tolerating up to 1 gap day (or gap week) per rolling 30-day window without breaking the streak count — no "you have 2 freezes remaining" inventory UI, no separate freeze-usage table. This satisfies the design guide's actual goal (a missed day doesn't erase weeks of progress) with no new stored state; revisit if the owner wants an explicit earnable/spendable freeze token instead once this is in front of a user.
- **No push-notification tie-in** (e.g., a "your streak is about to reset" reminder): this app has no notification-*scheduling* infrastructure at all yet — `notification_preferences` is storage-only (confirmed via a full-repo grep for `expo-notifications`/schedule calls, none found) — so there is nothing for this phase to hook into. Deferred to whichever future phase actually builds notification delivery.
- **No feature is ever gated behind a level or badge** — per the design guide's explicit "no gated features behind levels for MVP" line and PRD Story 7's AC.
- **No leaderboards/social comparison** — per the design guide §5 and PRD Story 7's AC; consistent with this app's local-only, no-accounts architecture (nothing to compare against even if desired).

### Acceptance criteria
- [x] Progress tab (`ProgressScreen.tsx`) shows a real level/XP bar computed live from local data, replacing the Phase 1 placeholder — `engine/gamification.ts`'s `computeXpTotal`/`computeLevel`.
- [x] Progress tab shows the daily tracking streak and weekly full-plan streak, each tolerating up to 1 gap per rolling 30-day window before resetting (the streak-freeze mechanic) — `computeDailyTrackingStreak`/`computeWeeklyFullPlanStreak`.
- [x] Progress tab shows a badge case with all 7 MVP badges: earned ones show their earned date, unearned ones render locked/silhouetted — `earned_badges` table (schema v7 + migration), `data/earnedBadges.ts` (same data-access pattern as `data/favoriteRecipes.ts`), `evaluateBadgeEligibility` run on Progress-tab focus and after each badge-relevant action.
- [x] A badge, once earned, stays earned even after the underlying streak/count later drops below its criteria — verified by a test that breaks a streak after earning "7-Day Tracker" and confirms the `earned_badges` row persists.
- [x] `TrackerScreen`'s summary panel shows a small streak/badge indicator alongside the existing consistency stat and LLM recap, closing the design guide §1.3 gap flagged since Phase 5.
- [x] No screen or suggestion path checks the user's level/XP/badges before allowing access to a feature — a deliberate absence, spot-checked in review rather than tested for (there's no code path to test the *lack* of).
- [x] All new local writes (`earned_badges`) covered by the same real-WatermelonDB-round-trip test convention already used for every other `data/` table — `earnedBadges.test.ts`.
- [x] `engine/gamification.ts`'s streak/XP/level/badge-eligibility functions covered by unit tests with realistic multi-week `food_log`/`planned_meals`/`favorite_recipes` fixtures, including a streak-freeze-tolerance case and a streak-broken-badge-still-earned case.

**Follow-up polish (owner feedback 2026-07-23, same day):** the initial build was flagged as too text-heavy for a "fun/celebratory" gamification surface, and using the app's default green instead of the design guide's actual dedicated gamification palette. Fixed: `BadgeCell.tsx` now leads with a large Trophy Gold (`#FBBF24`, per the design guide's "badge icon backgrounds/borders only" note) icon circle per badge (`badgeIcons.ts`, `@expo/vector-icons`, already a dependency); `ProgressScreen.tsx`'s level/XP bar switched to Zest Purple (`#7C3AED`, the design guide's actual "XP bar, level-up moments" color); both streak displays got a Papaya (`#FF6B35`) flame icon, matching that color's own named "streak-flame icon" role. Also added `BadgeEarnedToast.tsx` — a Zest-Purple slide-down banner ("Badge earned! [name]"), since badges were previously earned with zero in-the-moment acknowledgment; `gamificationSnapshot.ts` gained a `justEarnedBadges` field (badges that crossed their threshold on that specific call — already naturally de-duplicated by the existing award-once persistence, no extra bookkeeping needed) to drive it, wired into both Progress and Tracker screens.

---

## [x] Phase 15: Local Notifications (Meal Reminders, Plan-Gap Drip, Badge Celebrations)

**User stories**: none directly (same "design-guide-driven, not PRD-driven" basis as Phases 8/11/14's UI work before PRD Story 7 existed). Two of the four notification types (weekly planning reminder, meal check-in digest) are the design guide's §4 spec, unbuilt since Phase 2 despite working preference UI/data table; two (plan-gap drip, badge-earned push) are new, owner-requested 2026-07-24.

**Why this phase exists:** `notification_preferences` (schema v2) and its onboarding/Settings form have existed since Phase 2, but nothing ever actually scheduled a notification — `expo-notifications` wasn't even installed. Phase 14's badge-earned toast only shows live, in-app; a badge earned while backgrounded or on a screen that doesn't evaluate gamification state went uncelebrated. This phase wires real delivery for both gaps.

### What to build

**Local scheduling, not true remote push** — consistent with this app's local-only, no-accounts architecture. `expo-notifications`' local scheduling is OS-delivered once scheduled, no server/background task needed for delivery itself (no headless-JS/background-fetch task on either platform). Four types, capped at **2/day per target day**, owner-confirmed priority **badge-earned > plan-gap drip > weekly reminder > meal check-in**, one orchestrator (`domains/notifications/notificationScheduler.ts`'s `recomputeAndScheduleNotifications`) triggered from exactly two places (`RootNavigator.tsx`'s launch effect + an `AppState` foreground listener) — the honest, only-feasible model given Expo-managed apps have no general-purpose background execution.

**Corrected 2026-07-23**: `badge_earned` is the only type that must be evaluated live (`trigger: null`) — a badge's earning moment is inherently unpredictable. Every other type, including the plan-gap drip, is scheduled with a real future OS `DATE` trigger so it fires even if the app is never reopened again — required for the drip specifically, since its entire purpose is reaching a user who has *stopped* opening the app. Each run prescheules every not-yet-crossed threshold from the current gap anchor; only an already-crossed threshold fires immediately as a one-time catch-up. Because the anchor can go stale (the user plans again, resolving the gap, before a prescheduled notification fires), every run also cancels any pending drip-gap OS notification whose dedupe key no longer matches the current anchor (`getAllScheduledNotificationsAsync`/`cancelScheduledNotificationAsync`) — the one place in this feature that does the cancel-and-reschedule bookkeeping the "engineering-judgment scope calls" below otherwise deliberately skips.

**New table, `notification_log` (schema v8):** `{ notification_type, dedupe_key, sent_at }` — backs both the 2/day cap (count rows whose `sent_at` falls on a given target day — `getSentCountForDay`, not hardcoded to "today," since candidates can now be prescheduled days ahead) and per-instance dedup (has this exact drip threshold/badge/week/day already fired?).

**New engine module, `engine/notificationContent.ts`:** pure `{ title, body }` builders per type, all following the design guide's anti-guilt tone rule. `engine/gamification.ts` gained `findNearestBadgeProgress` for "you're N away from X" near-miss copy, opportunistically appended to drip messages.

**Backend-served drip schedule** (owner's explicit ask — configurable "without a code change"): new `GET /config` route returns `DRIP_SCHEDULE_DAYS`, a plain Lambda env var (not Secrets Manager — not sensitive), changeable via `aws lambda update-function-configuration` with zero app rebuild. `providers/real/remoteNotificationConfig.ts` falls back to a bundled `[2, 5, 7, 14]` default on any failure.

### Decisions confirmed (owner asked directly, 2026-07-24)
- **Drip-schedule storage: plain Lambda env var, not a real Secrets Manager secret** — the day-offset numbers aren't sensitive; an env var achieves the same "no app rebuild" goal with no new IAM grant or Secrets Manager resource.
- **Priority order under the 2/day cap: badge-earned > plan-gap drip > weekly reminder > meal check-in** — most rewarding/time-sensitive first.

### Engineering-judgment scope calls (not asked about individually)
- **No cancel-and-reschedule-for-freshness system**, except for the plan-gap drip's anchor validity specifically (see above). Once a notification type is scheduled for a given day/week/gap, its *content* isn't revisited later even if the app reopens with fresher data — content is only ever as fresh as the last app-open that scheduled it, the same bounded-freshness tradeoff already accepted for Phase 14's badge/drip copy generally. This is distinct from the drip's cancellation case: that's about a scheduled notification becoming outright *invalid* (the gap it was for no longer exists), not merely stale.
- **Meal-slot → typical clock time** (nothing in the schema maps one): breakfast 8:00, lunch 12:30, dinner 18:30, snack 15:00, +90 minutes per the design guide's "typical time" language; EOD digest fires at a fixed 20:30.
- **Plan-gap anchor with no plans ever**: `notification_preferences.createdAt` (`getNotificationPreferencesCreatedAt`) — the only "onboarding completed at" proxy the schema has.
- **"Silent" badge detection triggers from app launch + foreground only** — not threaded through every planning/favoriting mutation call site across 6+ recipe-card screens; a badge earned there surfaces on the next app open, the same latency every other notification type in this phase accepts.
- **Nutrient-goal encouragement rides on the drip message**, not a 5th standalone type — `buildNutrientGoalMessage` only considers `fromConditionRule: false` grid rows (always floor/target semantics; a condition-rule match could be a ceiling, the opposite framing).
- **No new Settings UI** for the two new types (drip, badge-earned) — gated by OS permission + the shared cap only, same as the existing "global mute" is already satisfied by disabling OS notification permission.

### Acceptance criteria
- [x] Completing the notification-preferences step (onboarding or Settings) prompts for OS notification permission — `NotificationPreferencesForm.tsx`.
- [x] Weekly reminder content reflects the upcoming week's real planned-day count, using the design guide's exact wording.
- [x] Meal check-in digest fires only when at least one planned meal that day is unlogged past its typical-time+90-minutes window.
- [x] Plan-gap drip fires at the configured thresholds (real `/config` value when reachable, bundled default otherwise), once per gap per threshold — only the largest *already-crossed* threshold fires immediately as catch-up; every not-yet-crossed threshold is **prescheduled** as a real future OS trigger from the current anchor, so the drip still reaches a user who never reopens the app again before a later tier arrives.
- [x] A badge earned outside the in-app toast's view gets pushed; badge-awarding's existing idempotency means it's never both toasted and pushed for the same earning.
- [x] Never more than 2 notifications land on the same *target* day — verified with 3 same-day-eligible candidates, only the top 2 by priority scheduled; the cap is keyed by each candidate's actual scheduled fire date, not the day the orchestrator happened to run.
- [x] A prescheduled drip notification is cancelled if the user resolves the gap (plans again) before it fires — verified by mocking a stale pending `drip_gap` OS notification and confirming it's cancelled on the next run.
- [x] `notification_log` round-trip covered by a real-WatermelonDB test; `notificationScheduler.ts`'s priority/cap/dedup logic covered with `expo-notifications` mocked (10 scenarios: permission gating, badge/drip/weekly-reminder scheduling, dedup-on-rerun, gap math including prescheduling and stale-anchor cancellation, the per-day 2/day cap with priority ordering).
- [x] `GET /config` deployed and verified live (Cognito-signed request), `cdk diff` reviewed before deploy — only the expected new route/env var, no IAM broadening beyond the existing per-route pattern.

---

## [ ] Phase 16: SaMD Compliance Review + Bedrock Guardrails Hardening

**User stories**: none directly — closes the PRD §4 "Recommend a healthcare regulatory attorney review before public launch, not just an internal check" line and its risk-register entry ("Regulatory drift (FDA framing, state health-data law changes) — Legal review before launch; revisit product copy and Guardrails config if guidance shifts").

**Why this phase exists:** `infra/lib/guardrails-stack.ts`'s two denied-topic definitions were always flagged as "Claude Code's draft... not a final legal-reviewed policy" pending exactly this review, and Phase 7/9 already found the topic classifier imprecise (blocks on topical proximity, not the actual distinguishing factor) at the ~80% rate that got `/explain`'s symptom-correlation path replaced with a deterministic template. Production verification on 2026-07-31 (after the prod-account redeploy) found the same imprecision now shows up in `/explain`'s still-live `recipe_fit`/`tracker_recap` kinds too: 5/9 realistic test payloads blocked (~55%), including the empty-facts "no data yet, add some" encouragement message, which contains no condition/nutrient/symptom content at all. Owner reviewed live 2026-07-31 and decided: leave as-is for now (client-side silent fallback to facts-only already covers it, and confirmed no wasted Bedrock inference spend — blocked calls are input-stage denials per AWS billing docs, 4-6x faster than a real completion, so only the guardrail's own evaluation fee applies, not model tokens) — but track this as its own phase rather than let it stay an open loop.

### What to build / review
- The actual healthcare-regulatory-attorney review PRD §4 calls for, covering product copy (onboarding, in-app explanations, marketing) and the Bedrock Guardrails config together, not just an internal check.
- Re-examine `infra/lib/guardrails-stack.ts`'s two denied-topic definitions/examples with real production block-rate data in hand (this phase's own finding above, plus Phase 9's ~80% finding) — is the current ~55% block rate on `recipe_fit`/`tracker_recap` an acceptable cost of avoiding real bypass risk, or an over-broad definition worth narrowing (e.g. Bedrock's STANDARD tier for longer, more precise topic definitions, at the cost of requiring cross-region inference)?
- Decide whether the empty-facts encouragement path (zero condition/nutrient content, blocked anyway) is worth a targeted fix — e.g. skip the Bedrock/Guardrail call entirely for that case and return the encouragement copy client-side or via a deterministic template, same pattern Phase 9 already used for symptom-correlation narration, rather than paying a guardrail-evaluation call for content that never needed LLM narration in the first place.

### Not yet decided (flag for owner when this phase starts)
- Whether to commission the attorney review now or bundle it with a later pre-launch milestone.
- Whether guardrail tuning happens before or after that review (tuning based on non-legal judgment risks drifting further from the PRD's compliance intent without the review that's supposed to anchor it).

---

## [ ] Phase 17: Security Review Remediation — Encryption at Rest (SQLCipher) + Backend Hardening

**User stories**: none directly — closes all 13 findings from `plans/security-review-findings-2026-08-01.md`, the pre-App-Store-submission full-codebase security audit (3 Medium mobile, 2 Medium backend, 8 Low/Info across both).

**Why this phase exists:** the audit found health data (conditions, symptoms, food log, consent records) stored in plain SQLite — readable directly on a rooted/jailbroken device or via an unencrypted local backup — plus a consent-copy claim that didn't match what was actually transmitted, unbounded LLM-bound request fields, and several smaller hardening gaps. All 13 findings are closed as of this phase; the one item still open is device/emulator verification of the Android SQLCipher build, which the environment that built this phase couldn't do (no Android SDK).

### What was built

**Mobile:**
- Corrected the consent form's "de-identified summary" claim (`HealthDataConsentForm.tsx`) — the real condition name was always sent to `/explain` verbatim, never stripped. The disclosure now says what's actually true (no name/account ID, since Convita collects neither) — bumped `HEALTH_DATA_CONSENT_VERSION` to `'3'` and, for the first time, actually wired version-mismatch enforcement into `getHealthDataConsentStatus` (the prior `'1'`→`'2'` bump recorded a version but never re-prompted anyone on mismatch).
- `exportFileCleanup.ts` sweeps leftover data-export/HSA-FSA-letter PII files from the cache directory at app startup and before every new export — `Sharing.shareAsync`'s promise resolution isn't a reliable "the receiving app is done reading it" signal on every platform.
- **WatermelonDB is now encrypted at rest with SQLCipher**, patched into `@nozbe/watermelondb`'s JSI SQLite adapter via `patch-package` (adapted from the unmerged, community-maintained Nozbe/WatermelonDB#1635 — no official or maintained encryption support exists for this library, and the native `ios`/`android` projects regenerate from scratch on every `expo prebuild`, so the patch has to survive `npm install` and a custom Expo config plugin, `app/plugins/withSqlCipher.js`, has to re-apply the native build flags on every prebuild). A random 256-bit key is generated once per install and stored in Keychain/Keystore via `expo-secure-store`; database init is now async (`App.tsx` waits on the key before mounting `RootNavigator`). Also fixed `app.json`'s `disableJsi: true`, a pre-existing bug that silently kept **Android** off the JSI native module entirely — encryption is JSI-only, so this was a real prerequisite, not a drive-by fix.
  - **Verified on iOS simulator**: real build, real launch, and the on-disk `dietapp.db` confirmed genuinely encrypted (`file` reports generic `data`, not `SQLite 3.x database`; header isn't `SQLite format 3`; the plain `sqlite3` CLI refuses to open it) — not just "the build succeeded." Also verified the key survives a full app kill + relaunch (re-opens the same encrypted file with the Keychain-retrieved key).
  - **Not verified on Android** — no SDK in the environment that built this. The config plugin correctly generates a matching `android/build.gradle` (`rootProject.ext.encryptedDB = true`) and the property names line up with the patched native `build.gradle`/`CMakeLists.txt`, but nobody has compiled or booted it on a device/emulator.
- Runtime shape validation on every real provider's network response (`validateResponse.ts`) — a malformed backend response used to crash downstream (e.g. `data.results.map` on `undefined`) instead of failing loudly.
- Local notification copy no longer names the specific nutrient a user is close to hitting (`buildNutrientGoalMessage`) — that text is what iOS/Android show on the lock screen, unauthenticated; the detail is still one tap away inside the app.
- Stripped the raw error object from `database.ts`'s `onSetUpError` console log in production builds (`__DEV__`-gated).

**Backend/infra:**
- Field-level schema validation on `/explain` and `/suggest` (`validateRequest.ts`) — enum/length/count caps on every field before it's template-interpolated into the Bedrock prompt, replacing top-level-shape-only checks.
- 1MB request body cap ahead of `JSON.parse`, plus a tighter per-method API Gateway throttle (3rps/5burst vs. the API-wide 10rps/20burst) on the two Bedrock-backed routes specifically, since those are the only ones with a real per-call cost.
- `usdaSnapshotBuilder.ts`'s dynamic SQL column interpolation now asserts through a runtime allowlist (`assertIsUsdaSnapshotNutrientField`) co-located with the source-of-truth field list, instead of trusting the type system alone.
- `secrets.ts`'s Secrets Manager payload is now shape-validated — a missing/malformed `USDA_FDC_API_KEY` used to silently become the literal string `"undefined"` embedded in a live request URL instead of failing loudly at startup.
- `bedrockExplain.ts`/`bedrockSuggest.ts` give a clear error on a malformed Bedrock response body instead of a bare `JSON.parse` `SyntaxError`.
- `X-Content-Type-Options`/`Cache-Control: no-store` added to every API response.
- Pinned `@aws-sdk/client-*` version floors to their actual installed versions — three of four packages were still on a wide-open `^3.0.0` (only `client-bedrock-runtime` had already been pinned).

### Engineering-judgment scope calls (not asked about individually)
- SQLCipher key management uses a random-per-install key in Keychain/Keystore, not a user-derived passphrase — there's no login/PIN concept anywhere else in this app's local-only, no-accounts architecture, and inventing one just for this would be a bigger product change than the finding asked for.
- A lost/cleared Keychain-Keystore entry (e.g. an OS-level data wipe) makes the encrypted database permanently unreadable — the same failure mode as losing the device passcode that protects the Keychain itself, and consistent with this app's existing "local-only, no cloud backup" posture (a lost/wiped device already meant lost data before this phase).

### Not yet decided (flag for owner when this phase closes)
- Who builds/boots the Android SQLCipher path on real tooling, and when — this is what's blocking calling Android encryption-at-rest actually verified, rather than "should work based on the generated build files."

### Acceptance criteria
- [x] All 6 mobile findings from the 2026-08-01 security review closed, tested, committed to `main`.
- [x] All 7 backend/infra findings from the 2026-08-01 security review closed, tested, committed to `main`.
- [x] iOS: SQLCipher build boots on simulator, on-disk database confirmed non-plaintext by inspecting the raw file, key survives a full app kill + relaunch.
- [ ] Android: SQLCipher build compiles and boots on a real device or emulator, with the same "confirm the file isn't plaintext" check performed on iOS.
