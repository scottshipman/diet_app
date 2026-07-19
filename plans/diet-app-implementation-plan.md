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

## [ ] Phase 0: AWS & Project Infrastructure Setup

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
- [ ] Owner has confirmed Bedrock model access is enabled (explicit check-in, not assumed)
- [x] Owner has supplied a USDA FDC API key to be loaded into Secrets Manager — loaded 2026-07-19, verified present (not placeholder/empty) without ever displaying the key value.

---

## [ ] Phase 1: RN App Scaffold & Local Database Schema

**User stories**: foundational (supports 1, 4, 6)

### What to build

Initialize the React Native project and navigation shell (Onboarding, Home/Tracker, Conditions, Symptoms, Recipes, Recipe Detail, Settings — placeholder screens are fine). Implement the WatermelonDB schema for all core tables listed in the architectural decisions above. No business logic yet — this phase proves the schema and navigation shell work end-to-end.

**Decisions confirmed 2026-07-19** (owner asked when ambiguous, per the standing directive):
- Android: no SDK/emulator on this dev machine — iOS-only verification for this phase, Android deferred as a documented gap, not attempted.
- Navigation shell built to the design guide's §1.5 5-tab bottom-bar IA (Planner/Tracker/Cookbook/Progress/Settings), not the implementation plan's flat screen list above — owner corrected an initial misread of their own answer, confirming the design guide's IA is the one to build. See `app/README.md` "What's here" for the resulting navigator structure (`RootNavigator` -> `MainTabs` -> `SettingsStack`).
- Schema is at the table level in the plan, not the column level (no PRD file exists in `/plans` to specify fields) — column design was Claude Code's engineering judgment; see `app/README.md` "Schema notes" for the reasoning.

### Acceptance criteria
- [ ] RN project builds and runs on both an iOS simulator and an Android emulator — **not verified this phase.** Android: no SDK on this machine. iOS: `expo prebuild` succeeds but `pod install` fails — this Mac (macOS 12.7.6 Monterey, Xcode 14.2) has a broken system-Ruby/CocoaPods toolchain (Xcode 14+ stripped the Ruby.framework headers system Ruby needs for native gem extensions), and Homebrew's CocoaPods formula wants to compile LLVM from source (45+ min) on an OS this old rather than use a bottle. **Owner is moving to a newer Mac after this phase — resume here first** (see `app/README.md` "Known local-environment gaps" for exact resume steps). Everything else in this phase was verified by means that don't require a working simulator (see below) specifically so this is the only remaining gap.
- [x] WatermelonDB schema/migrations run cleanly; every table from the architectural decisions exists — verified via a real (not mocked) `SQLiteAdapter` write-then-read against all 7 tables, `app/src/data/__tests__/database.test.ts`, backed by `better-sqlite3` under Node.
- [x] Navigation shell renders all top-level screens (placeholder content acceptable) — verified via an actually-executed React render + navigation traversal (not just a typecheck): `app/src/navigation/__tests__/RootNavigator.test.tsx` renders `RootNavigator`, enters the tab bar from Onboarding, visits all 5 tabs, drills into the Settings tab's nested Conditions/Symptoms screens, and pushes Recipe Detail with a route param. This does not prove the WatermelonDB native module links on a real iOS/Android build — that's still gated on the iOS build above.
- [x] At least one write-then-read round-trip test exists (e.g., insert a dummy condition row, read it back) — same test as above (creates a `Condition` row, reads it back by id, asserts all fields match).

---

## [ ] Phase 2: Medical History Onboarding (Conditions + Symptoms)

**User stories**: 1, 6 (data capture only — no correlation logic yet, that's Phase 9)

### What to build

The full onboarding flow: condition picker sourced from the 7-condition MVP library (cap of 5 active conditions; selecting a 6th triggers a "deprioritize one" prompt rather than silently dropping one), and a symptom checklist sourced from the 28-symptom library with severity/frequency capture and free-text notes for both conditions and symptoms. Everything writes to the local DB only. Include a post-onboarding screen to view/edit selected conditions and logged symptoms at any time.

The two libraries (condition-rules table and symptom-nutrient mapping table) should be bundled as versioned JSON files, referenced by this phase's UI but not hardcoded into components — this matters because Phases 3 and 9 consume the same JSON.

### Acceptance criteria
- [ ] User can select up to 5 conditions from the full library; a 6th selection attempt triggers the deprioritization prompt (not a silent drop)
- [ ] User can log any number of symptoms with severity/frequency and free text
- [ ] All entries persist locally across app restarts
- [ ] Condition and symptom library content lives in versioned JSON files, not inline component code
- [ ] Edit/remove flow works for both conditions and symptoms post-onboarding

---

## [ ] Phase 3: Nutrient Engine Foundation

**User stories**: foundational (supports 2, 3, 4)

### What to build

The deterministic core, unit-testable in isolation with no UI dependency. Two pieces:

**(a) USDA FoodData Central client, stubbed.** Define a `NutrientDataProvider` interface. Ship a mock implementation returning realistic canned nutrient data for a small fixed set (10+) of representative test foods — the real USDA key isn't wired in yet (that's Phase 6, contingent on the Phase 0 manual step). Structure the interface so the real implementation is a drop-in replacement with no call-site changes.

**(b) Condition-rules evaluator.** The bundled JSON condition-rules table (ceilings/floors/pattern flags, covering all 7 MVP conditions per the PRD) plus a deterministic evaluator function that takes a food/recipe's nutrient profile and the user's active conditions, and returns a per-condition fit status (fits/caution/conflict) *and* the specific numeric fact driving that status (e.g., "68% of daily sodium limit").

This phase is the concrete implementation of the PRD's "LLM explains, never calculates" principle — nothing here should require or assume an LLM call.

### Acceptance criteria
- [ ] `NutrientDataProvider` interface defined; mock implementation covers at least 10 representative test foods
- [ ] Condition-rules JSON covers all 7 MVP conditions with ceiling/floor/pattern rules as specified in the PRD
- [ ] Evaluator has unit tests for: single-condition fit, single-condition conflict, and a genuine multi-condition conflict (diabetes + CKD sodium/potassium, per the PRD's example)
- [ ] Evaluator output always includes the specific numeric fact required for later LLM grounding — never just a flag with no number behind it

---

## [ ] Phase 4: Recipe Corpus & Fit Evaluation UI

**User stories**: 2

### What to build

Recipe browse/search/detail screens. Recipe content itself is stubbed: define a `RecipeProvider` interface with a seed implementation of 10–20 hand-entered recipes (full nutrient panels included), standing in for the real MyPlate Kitchen/Nutrition.gov ingestion pipeline — bulk-access terms with USDA/NAL aren't confirmed yet per the PRD's flagged risk, so don't build a scraper against assumptions about those terms. Recipe detail screen wires into the Phase 3 evaluator to display per-condition fit status and its underlying numeric facts.

### Acceptance criteria
- [ ] `RecipeProvider` interface defined; seed implementation returns 10–20 recipes with full nutrient panels
- [ ] Recipe list/search/detail screens work against the seed data
- [ ] Recipe detail screen shows fit/caution/conflict per active condition, using the Phase 3 evaluator
- [ ] Cross-condition conflicts are shown explicitly, never silently resolved to a single condition's answer (per PRD Story 2)

---

## [ ] Phase 5: Food Tracker

**User stories**: 4

### What to build

Manual food entry and log-from-recipe (portion-scaled) logging, both writing to `food_log`. Daily/weekly running nutrient totals computed against every active condition's thresholds via the Phase 3 evaluator. A tracker view showing running totals per active condition.

### Acceptance criteria
- [ ] Manual entry and recipe-based logging both persist to `food_log`
- [ ] Daily/weekly totals compute correctly against multiple simultaneous conditions
- [ ] Tracker view updates live as entries are added, per active condition

---

## [ ] Phase 6: AWS Backend Proxy

**User stories**: foundational (supports 3, 5, 6 via later phases)

### What to build

The real Lambda + API Gateway backend. Client-side: implement the Cognito unauthenticated-identity sign-in flow to obtain scoped temporary credentials before calling the backend. Backend-side: Lambda reads `USDA_FDC_API_KEY` (and placeholders for future keys) from Secrets Manager at runtime, exposes a real USDA FDC lookup endpoint, and stubs a Bedrock-invocation endpoint (wired to a live prompt in Phase 7). Configure Bedrock Guardrails now even though nothing calls them yet: block diagnostic/treatment claims and block symptom-causal claims, per the PRD.

This is the point where Phase 3's mock `NutrientDataProvider` gets a real implementation behind the same interface — **only swap it in after confirming with the owner that the USDA key is actually loaded into Secrets Manager and the endpoint is reachable.**

### Acceptance criteria
- [ ] Lambda retrieves keys from Secrets Manager at runtime — no keys in code or committed env files
- [ ] API Gateway endpoint reachable only via a valid Cognito-issued temporary credential, not a static client-side key
- [ ] Real USDA FDC integration behind the Phase 3 `NutrientDataProvider` interface, verified against at least 5 real lookups
- [ ] Bedrock Guardrails configuration exists and is testable, even before Phase 7 wires it to a live prompt

---

## [ ] Phase 7: LLM Explanations

**User stories**: 3

### What to build

Wire the Phase 3/5 computed facts into a Bedrock call (via the Phase 6 backend) generating the natural-language explanation. Stub this behind an `ExplanationProvider` interface with a canned-response mock, usable before Bedrock model access is confirmed live (Phase 0's manual step) — swap to the real Bedrock-backed implementation once the owner confirms model access is enabled.

### Acceptance criteria
- [ ] `ExplanationProvider` interface defined; mock returns realistic canned explanations that reference the specific input facts (not generic text)
- [ ] Real Bedrock implementation: 100% of numeric claims in generated output trace to a value passed into the prompt (grounding test harness per the PRD's evaluation strategy)
- [ ] Explanation UI integrated into recipe detail and tracker views
- [ ] Guardrails verified against a red-team prompt set attempting diagnostic/treatment claims — target 0% bypass, per the PRD

---

## [ ] Phase 8: LLM Conversational Meal Suggestion

**User stories**: 5

### What to build

Chat-style input UI. Backend orchestration: take the free-text query plus the user's active conditions/preferences, pre-filter recipe candidates via the Phase 3 evaluator, then use Bedrock (via the Phase 7 provider) to select and narrate the best-fit suggestions from that pre-filtered set only — never a freely generated dish outside the recipe corpus.

### Acceptance criteria
- [ ] Conversational responses only ever surface recipes that exist in the Phase 4 corpus, never a fabricated one
- [ ] Condition-fit pre-filtering happens before the LLM call, not after

---

## [ ] Phase 9: Symptom-to-Nutrient Correlation + Red-Flag Routing

**User stories**: 6 (completion)

### What to build

Wire the symptom log (Phase 2) and tracked intake (Phase 5) into the deterministic engine (Phase 3) to check the nutrient floors associated with each logged symptom, using the bundled symptom-nutrient mapping JSON (28-symptom library, per the PRD). Use the Phase 7 explanation provider to narrate results in strict correlation-only language. Implement the hard-coded red-flag path — excessive thirst/frequent urination, unexplained rapid weight loss — that bypasses the nutrient-correlation note entirely and returns a direct clinician-referral response instead.

### Acceptance criteria
- [ ] Symptom-nutrient mapping table implemented as bundled JSON, covering all 28 symptoms from the PRD
- [ ] Red-flag symptoms always trigger the direct clinician-referral response, never a nutrient correlation note
- [ ] All non-red-flag symptom outputs use correlation-only language, verified against Guardrails (no causal claims)

---

## [ ] Phase 10: Settings, Data Export, HSA/FSA Doc, Local Backup

**User stories**: supports the PRD's local-data-loss risk mitigation

### What to build

Settings screen (condition/symptom management if not fully covered by Phase 2, app preferences). A local data export-to-file feature, mitigating the "no cloud backup in v1" risk flagged in the PRD. A downloadable HSA/FSA superbill/Letter-of-Medical-Necessity template.

### Acceptance criteria
- [ ] User can export all local data to a file and confirm it contains conditions, symptoms, and tracker history
- [ ] HSA/FSA template is downloadable/shareable from within the app
- [ ] Settings screen supports condition/symptom edits and basic app preferences
