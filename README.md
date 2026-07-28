# Condition-Aware Nutrition Companion

A React Native mobile app — planner, tracker, and LLM interface for
condition-aware nutrition — built solo, local-only (no accounts, no
server-side health data storage). Full context lives in `/plans`:

- `plans/diet-app-prd.md` — product requirements (personas, user stories/ACs, the MVP condition and symptom libraries, regulatory framing)
- `plans/diet-app-implementation-plan.md` — phase-by-phase build plan (source of truth for sequencing)
- `plans/diet-app-architecture.md` — technical architecture and stack decisions
- `plans/diet-app-design-guide.md` — UX flows, visual style, gamification spec

## Status

**Phase 0 (AWS & Project Infrastructure Setup): deployed and verified.**
All 3 stacks live (`DietAppSecrets-dev`, `DietAppBackend-dev`,
`DietAppCognito-dev`); IAM auth confirmed enforced on the API; live Bedrock
invocation confirmed working; real USDA FDC key loaded. See
`infra/README.md` for details. Only optional item outstanding: an AWS
Budgets billing alarm.

**Phase 1 (RN App Scaffold & Local Database Schema): code complete,
verified via Jest, and (2026-07-20, on the owner's new Mac) verified on
real iOS and Android builds.** Both native builds surfaced and required
real fixes — a CocoaPods dependency conflict, an upstream Swift
compatibility bug, three rounds of Babel plugin-ordering issues, and an
Android JSI-wiring incompatibility with RN's New Architecture — none of
which the Jest suites or `tsc` could have caught, since neither exercises
a real native compile or Metro's actual transform pipeline. See
`app/README.md` — "Native builds (iOS + Android) — resolved on the new
Mac" for the full diagnostic trail and the exact fix for each.

**Phase 2 (Medical History Onboarding): code complete and verified via
Jest, plus notification-preferences and (this update) food-preferences
steps added afterward at the owner's request.** Built out of sequence,
after Phases 3/4 (the owner had asked to jump ahead to those first,
since neither depended on onboarding UI). Full 6-step wizard matching
the design guide's §1.1 flow exactly (Welcome -> Conditions -> Symptoms
-> FoodPreferences -> NotificationPreferences -> Summary): condition
cap-of-5 with an in-context deprioritize prompt (not a blocking error),
symptom checklist with severity/frequency and free-text notes, the
29-entry symptom library as bundled JSON, food preferences (dietary
pattern, FDA "Big 9" allergies/intolerances, disliked-ingredients tag
input, cooking time/equipment — entirely optional), weekly-reminder
day/time with no hardcoded default plus meal check-in on/off and
digest-vs-per-meal granularity, two real schema migrations (v1 -> v2 ->
v3, adding `notification_preferences` then `food_preferences`),
post-onboarding edit screens in Settings reusing the exact same
picker/checklist/form components, and a real "skip onboarding if
already completed" check on app launch. Phase 4's Recipe Detail screen
now shows real fit/caution/conflict output once a user completes this
flow, with no changes needed on that end. See `app/README.md` —
"Onboarding notes" and "Food preferences notes" for the decisions made
with the owner (including a mid-build correction on notification
granularity timing, and where the food-preference option lists came
from, since neither the PRD nor the design guide enumerates them).
**Superseded 2026-07-24** — the symptom checklist's severity/frequency
control and free-text notes, described above, were removed; see
`app/README.md` "Symptom simplification notes." Also superseded: the
Health Data Collection Consent gate (added later the same day, see
below) now lets declining consent skip straight to Food Preferences
instead of dead-ending the wizard, and `hasCompletedOnboarding` gained
a second, condition-count-independent signal so that path still reaches
Main on a return visit; see `app/README.md` "Decline-skip notes."

**Phase 3 (Nutrient Engine Foundation): code complete and verified via
Jest.** Deterministic condition-rules evaluator (`app/src/engine`) plus a
mock `NutrientDataProvider` (`app/src/providers/mock`) covering 12
representative foods. See `app/README.md` — "Engine notes" for the
condition-rules content sourcing and the scoping decisions made (pattern
rules deferred, floor rules capped at "caution").

**Phase 4 (Recipe Corpus & Fit Evaluation UI): code complete and verified
via Jest.** Seed `RecipeProvider` (`app/src/providers/mock`) with 15
recipes, nested Cookbook browse/search UI (`CookbookStack`:
CookbookHome -> RecipeList), and Recipe Detail wired into the Phase 3
evaluator — shows per-condition fit/caution/conflict with the specific
numeric fact behind each, and never collapses a cross-condition conflict
into one answer (verified against the PRD's own worked example both
directions). See `app/README.md` — "Recipe UI notes" for the two
navigation/data-sourcing decisions made with the owner this phase.

**Phase 5 (Food Tracker): code complete and verified via Jest.** Manual
entry (restricted to the mock `NutrientDataProvider`'s 12-food catalog, so
every entry stays evaluable — never a fabricated zero-nutrient guess) and
recipe-based, portion-scaled logging, both writing to the `food_log`
table Phase 1 already provisioned — **no new schema migration was
needed**, this table's shape already anticipated Phase 5. Daily and
rolling-7-day-average totals are evaluated against every active
condition's thresholds via the unmodified Phase 3 evaluator (an aggregated
total is just another `NutrientProfile` to it). At the owner's explicit
request, the Tracker view builds out the design guide's full mockup
(beyond the implementation plan's own smaller Phase 5 AC list): a
consistency stat, a macro breakdown chart, and a vitamins/minerals grid
against a new general-DRI reference table (with condition-specific rules
always taking precedence when one applies), plus a placeholder
plain-language recap — explicitly not a real LLM call, that's Phase 7. See
`app/README.md` — "Tracker notes" for the three decisions made with the
owner (mockup scope, the week-window definition, and the manual-entry
scope tradeoff) and why `react-native-svg` was deliberately not added for
the macro chart.

**Phase 6 (AWS Backend Proxy): deployed and verified live.** The Phase 0
infra was found completely torn down at the start of this phase (owner
confirmed expected, cost management between sessions) and was redeployed
as 4 stacks (added `DietAppGuardrails-dev`). The Lambda now has real USDA
FoodData Central routes behind the unmodified `NutrientDataProvider`
interface, restricted to Branded Foods only with an ingredient-text
keyword heuristic for the 3 boolean flags USDA has no structured field
for (owner-confirmed decision among 3 options). The client gained a real
Cognito unauthenticated-identity + SigV4 request-signing flow — no login,
one anonymous per-install identity scoped to invoke this one API and
nothing else. Bedrock Guardrails now exist (two denied topics: diagnostic/
treatment/medication claims, symptom-causal claims), drafted by Claude
Code and confirmed testable independently of Phase 7's live prompt.
**The real provider isn't wired in as the app's default yet** — still an
explicit, separate decision pending, per the plan's own instruction not to
swap silently. See `app/README.md` "Phase 6 notes" and `infra/README.md`
for the full verification trail (every check run without ever printing
the real USDA key value).

**Phase 7 (LLM Explanations): deployed and verified live.** The Phase 3/5
computed facts now generate a real Claude Haiku 4.5 narration via the
Phase 6 backend, behind an `ExplanationProvider` interface — and unlike
Phase 6's USDA provider, this one **is** wired in as the app's default,
since Phase 7's own gating condition (Bedrock model access confirmed) was
already satisfied back in Phase 0. Two independent safety nets sit
between Bedrock and the screen: the Guardrail server-side, and a
client-side grounding check that rejects any narration citing a number
absent from the exact facts sent — a real runtime safety net, not just a
test-time tool. Automatic-on-view, cached per request, and silently falls
back to the existing deterministic facts (Recipe Detail) or the Phase 5
template recap (Tracker) on any failure — never a blank or broken-looking
screen. Manual live testing against the deployed Guardrail caught and
fixed two real bugs (the system prompt itself tripping the Guardrail's
own classifier, and a guardrail-blocked response being mistakable for a
real explanation) and separately diagnosed a real AWS account regression
(an AWS Marketplace subscription gate blocking `InvokeModel` account-wide,
unrelated to any IAM policy in this repo). See `app/README.md` "Phase 7
notes" for the full trail, including a known, accepted classifier-noise
characteristic on hypertension/sodium-caution narration specifically.

**Phase 8 (LLM Conversational Meal Suggestion): code complete and verified
via Jest.** A free-text "Ask for a suggestion" entry point on the Cookbook
tab (a modal, single-turn, per the owner's decisions) pre-filters the
Phase 4 recipe corpus client-side — by condition-fit (never a "conflict"
candidate) and, closing a gap flagged back in Phase 2, by food preferences
too, since all 15 seed recipes were hand-tagged with dietary-pattern/
allergen/time/equipment metadata for this phase. A real Bedrock call
(`POST /suggest`, same guardrail and model as Phase 7) then selects and
narrates from that pre-filtered set only, via a forced tool-use response
validated against the exact candidate list by two independent layers
(server and client) — never a fabricated recipe. No silent fallback
content exists for a fresh query the way Phase 7's Tracker recap does, so
on any failure the screen falls back to the plain pre-filtered list itself
rather than a blank or broken screen. See `app/README.md` "Phase 8 notes".

**Phase 9 (Symptom-to-Nutrient Correlation + Red-Flag Routing): code complete
and verified via Jest, including live Guardrail testing.** A new bundled
table (`content/symptom-nutrient-mapping.json`, 29 entries) maps every PRD
symptom to the nutrient(s) commonly associated with it; checking those
against tracked intake required extending `NutrientProfile` with 11 new
nutrients (owner's explicit choice, the bigger of two scope options) and
backfilling realistic values across every mock food and recipe. Results
surface as highlighted rows in the Tracker's existing micronutrient grid
(no new screen, per the design guide) plus a "Symptom notes" box. That box
was originally real LLM narration; live Guardrail testing then measured
an ~80% block rate and found it structural (any output mentioning a
symptom and its nutrient together got blocked on topical proximity alone,
regardless of phrasing — confirmed by narrowing the Guardrail's own topic
definition and even removing its examples, with zero change). Replaced
with a deterministic template that guarantees the same correlation-only,
clinician-referral-including wording every time at zero AWS cost. The two
red-flag symptoms bypass all of this by construction, showing a
persistent clinician-referral banner instead. See `app/README.md` "Phase 9
notes" for the full testing trail. **Superseded 2026-07-24** — the
"Symptom notes" box described above was removed entirely for FDA/FTC
structure/function-claim compliance; see "Nutrient caption notes" below
for what replaced it.

**Nutrient caption notes (2026-07-24): code complete and verified via
Jest.** A real compliance gap in the Phase 9 feature above: the Tracker's
per-nutrient gauges and its "Symptom notes" box both paired a live,
personalized computed value with a named symptom ("May relate to logged
Persistent fatigue," "Iron intake has averaged 40%... which may relate to
your logged fatigue") — exactly the pattern FDA/FTC guidance treats as an
impermissible disease/symptom-mitigation claim rather than a permitted
structure/function claim, regardless of the hedging language. Notably,
this content was 100% client-side deterministic text that never touched
Bedrock — the ~80% Guardrail block rate Phase 9 measured and engineered
around was, in hindsight, the Guardrail correctly catching a real
compliance problem; routing around it with an unprotected client-side
template removed the safety net rather than fixing the underlying issue
(see `backend/src/services/bedrockExplain.ts`'s updated doc comment for
the full correction). Fix: `NutrientGauge` now shows a fixed,
non-personalized structure/function caption on every row unconditionally
(`engine/nutrientStructureFunctionCaptions.ts`, e.g. "Iron supports normal
red blood cell formation and oxygen transport") instead of any
symptom-derived text; the "Symptom notes" box and
`buildSymptomCorrelationNote` were deleted outright rather than reworded;
and a standing disclaimer ("Nutrient estimates are for educational
tracking only, based on USDA FoodData Central data. This tool does not
evaluate symptoms or diagnose medical conditions.") now sits under every
micronutrient grid (Tracker and Planner's day forecast, both of which
reuse the same `NutrientGauge` component). The underlying
symptom-correlation computation is untouched and still decides which
nutrient rows appear in the grid — only the symptom-naming text was
removed, not the feature's real nutritional value. See `app/README.md`
"Nutrient caption notes" for the full incident writeup.

**Phase 10 (Settings, Data Export, HSA/FSA Doc, Local Backup): code
complete and verified via Jest.** Settings' condition/symptom/preference
editing was already done (Phase 2); this phase adds a local data export
(all conditions, symptoms, preferences, and full tracker history, as
JSON, via the native share sheet — mitigating the PRD's "no cloud backup
in v1" risk) and a Letter of Medical Necessity template for HSA/FSA
purposes (not a superbill — this app issues no billable procedure codes),
pre-filled with the user's real active conditions and shown in-app with a
mandatory disclaimer before it can be shared. Both features use the same
`expo-sharing`/`expo-file-system` delivery mechanism; the export skips a
preview (the user's own data, to their own apps) while the LMN shows full
readable text first (a document meant for a third party). `expo-sharing`
registered a new native config plugin, so a rebuild is needed before this
is tested on-device — not yet done as of this phase's completion. See
`app/README.md` "Phase 10 notes".

**Phase 11 (Weekly Meal Planner — Grid, Suggestion Sheet, Favoriting):
code complete and verified via Jest.** Closes a gap flagged repeatedly
across Phases 1, 4, and 8 (the design guide's §1.2 7×4 weekly planner
grid — meant to be the app's home screen — was never one of the original
10 numbered phases, so Planner had stayed a Phase-1 placeholder and
Phase 8 routed meal suggestions through a Cookbook modal instead). The
real grid (rolling week, forward from today, unlike Tracker's
backward-looking window — presented as a day-strip over that day's 4
slots rather than a literal 28-cell table, a phone-width layout call), a
per-slot suggestion sheet reusing Phase 8's suggestion engine (LLM
suggestions / search directly / pick from Cookbook) as a root-level
modal, and recipe favoriting (never built before now — Cookbook only
ever linked to full-corpus search) via a shared heart-toggle component
on every recipe-card surface in the app. Favorited recipes are also now
sorted ahead of non-favorited ones before either suggestion flow reaches
the LLM. Two new local tables (`planned_meals`, `favorite_recipes`,
schema v4). See `app/README.md` "Phase 11 notes" for the full build
trail and `plans/diet-app-implementation-plan.md` "Phase 11" for the
scoping decisions.

**Phase 12 (Whole-Week Rapid Planning + Shopping List): code complete and
verified via Jest.** Two accelerants layered on Phase 11's already-working
grid. "Plan my week" rapid-fire mode batches Phase 11's own per-slot
condition-fit filter + favorited-first sort across all empty slots,
accept/skip one at a time — deliberately zero-LLM/zero-Bedrock-call (an
owner cost-minimization decision, not the implementation plan's original
default), using a deterministic Smooth Weighted Round-Robin picker that
both avoids back-to-back repeats of the same recipe within one run and,
via a 21-day `planned_meals` lookback, avoids the same recipe dominating
run after run across multiple weeks. "Generate shopping list" consolidates
every filled slot's ingredients for the visible week, summed by
name+unit and grouped into 8 grocery categories, with persisted
checkboxes (cleared only by an explicit "Clear checked items" button).
Required restructuring `Recipe.ingredients` from free-text lines into a
structured `{ name, quantity, unit, category }` shape across all 15 seed
recipes — deterministic, no LLM parsing, matching this app's existing
"no free-text guessing" precedent. One new local table
(`shopping_list_checks`, schema v5). See `app/README.md` "Phase 12 notes"
for the full build trail and `plans/diet-app-implementation-plan.md`
"Phase 12" for the original spec.

**USDA nutrient data: `RealNutrientDataProvider` live, served from an
EFS-mounted snapshot as of Phase 13 (2026-07-23).** `AddLogEntryScreen`
uses `RealNutrientDataProvider` as its default (was the 12-food mock) —
confirmed safe to flip via a live signed-request test against the
deployed backend before switching, not just assumed. Two real bugs found
and fixed via that live usage: Branded Foods' `description` is often an
identical generic string shared by dozens of real distinct products (now
disambiguated with the brand — `combineDescriptionAndBrand()`), and
Branded-Foods-only search left the vitamins/minerals grid nearly inert
for everyday groceries (most micronutrients are voluntary label
declarations most products skip) — search now also queries Foundation
Foods and SR Legacy (lab-tested, far more complete generic-food panels),
an owner-confirmed tradeoff since those two data types lack Branded's
added-sugar/ingredients fields.

A full local-caching pipeline (`backend/scripts/ingestUsdaFoodSnapshot.ts`
→ SQLite/FTS5 → S3) avoids FDC's 1,000 req/hr live rate limit at real
scale, but the real ingested snapshot (2,008,178 foods, ~1.0GB) couldn't
be downloaded+opened within a cold Lambda invocation's timeout when
served the original way (confirmed even at Lambda's memory maximum —
compute wasn't the bottleneck) — briefly parked on the live API while
the fix was scoped. **Phase 13 (built 2026-07-23):** the snapshot is now
served from a second, EFS-attached Lambda
(`diet-app-usda-snapshot-reader`) with no internet egress, invoked
synchronously by the existing api-handler and falling back to the live
API on any failure — chosen over DynamoDB, RDS/Aurora, OpenSearch, S3
HTTP-range-reads, and Provisioned Concurrency against a $3/month-per-user
cost ceiling. Verified live against the real 1.03GB/2,008,178-food
snapshot: a fully cold end-to-end request completed in 2730ms (vs. the
old design's 28+ second timeout), the live-API fallback was confirmed
working by deliberately breaking the reader Lambda invocation and
restoring it, and `cdk diff` confirmed zero NAT Gateway (or other
always-on fixed-cost resource) in the deployed change set. Recipe screens
are unaffected — see the recipe-corpus paragraph below for that separate
pipeline. See `plans/diet-app-implementation-plan.md` "Phase 13" for the
full spec, `backend/README.md` "USDA snapshot ingestion" (including its
own "Phase 13" section) for the incident writeup, decision rationale, and
verification numbers, and `infra/README.md` "USDA snapshot ingestion" for
the deploy-time operational steps.

**Recipe corpus: MyPlate Kitchen ingestion (code complete, real ingestion
run done — 1,072 recipes live in the app).** Closes the PRD §4 "MyPlate
Kitchen/Nutrition.gov bulk-access terms unconfirmed" risk, though not the
way it was originally framed: USDA's own `myplate.gov` was retired January
2026, and the corpus was ingested instead from `myplate.food`, an
independent third party that preserved USDA's 1,072 recipes as explicitly
public-domain-marked content after the retirement (verified directly, not
assumed — see `app/README.md` "MyPlate ingestion notes" for the full
provenance check). `app/scripts/ingestMyPlateRecipes.ts` extracts clean
structured JSON already embedded in each recipe page (no HTML-scraping
fragility) and maps it onto this app's `Recipe` shape
(`providers/mock/myPlateIngestion.ts`) — nutrition data mapped almost
field-for-field, but `mealType`/`dietaryPatterns`/`allergens`/`timeBand`/
`equipment` don't exist in MyPlate's data at all and are inferred
heuristically. Per an explicit owner decision, the inferred
`dietaryPatterns`/`allergens` are trusted at the same level as the 15
hand-authored recipes for `mealSuggestionFilter.ts`'s hard-exclude
filtering — the one genuinely safety-relevant judgment call in this
ingestion. `SeedRecipeProvider`'s existing injectable-array constructor
meant no new provider class was needed; the app's real screens now read
from `providers/mock/allRecipes.ts`'s `ALL_RECIPES` (hand-authored +
ingested, concatenated) instead of `SEED_RECIPES` alone. See
`app/README.md` "MyPlate ingestion notes" for the full field-mapping
table and known heuristic limitations.

**Health Data Collection Consent (2026-07-24): code complete and verified
via Jest.** Closes a real regulatory gap the PRD's §4 "Security & Privacy"
section had already flagged in principle (Washington's My Health My Data
Act) but never turned into a product requirement: MHMDA and Nevada SB 370
both require explicit, separate consent — not a bundled Terms/Privacy
checkbox — before collecting consumer health data, and this app's
Conditions/Symptoms screens had none. `HealthDataConsentGate`
(`app/src/domains/onboarding/components`) wraps `ConditionPicker` and
`SymptomChecklist` everywhere either is mounted — `OnboardingStack`'s
first visit and `SettingsStack`'s post-onboarding edit screens both reuse
the exact same two components, so one gate component covers every entry
point rather than a separate onboarding wizard step that `SettingsStack`
would need to duplicate. Per the owner's explicit decisions: `children`
(the real `ConditionPicker`/`SymptomChecklist`) is never revealed
without a grant, no exceptions; consent is a single shared grant covering
both Conditions and Symptoms (not two separate prompts); and a new
Settings screen (`HealthDataConsentScreen`) lets the user view grant
status and revoke it — revoking re-locks both screens behind the gate
again but does **not** delete the already-collected
`user_conditions`/`user_symptoms` rows, since that data was lawfully
collected under a consent valid at the time, and condition-aware features
elsewhere keep reading it until the user re-consents. New singleton table
`health_data_consent` (schema v9) records `granted`, a `consent_version`
string (so a past grant can be told apart from consent to future,
materially different copy), and `granted_at` (left untouched by a
revoke, so it survives as a true "last granted" timestamp independent of
WatermelonDB's own `updated_at`). Also folded into the Phase 10 local
data export for a complete backup. **Extended the same day** — declining
consent in the onboarding wizard specifically (not Settings) now skips
straight to Food Preferences instead of dead-ending, and
`hasCompletedOnboarding` gained a second signal (new schema v11 table
`onboarding_completion`) so that path still reaches Main on a return
visit. See `app/README.md` "Health Data Consent notes" and "Decline-skip
notes" for the full decision trail.

**FDA SaMD Educational Transparency (2026-07-24): code complete and
verified via Jest.** A second, distinct regulatory requirement from Health
Data Consent above (that one gates *collecting* condition/symptom data;
this one governs *disclosing* what a condition selection actually changes
once collection is allowed): the app's non-device-exemption FDA framing
(§4 of the PRD) requires that any dashboard number the app computes for a
user be explainable, not opaque. `ConditionEducationModal`
(`app/src/domains/onboarding/components`) now opens the moment a
condition is newly selected — never on deselection — showing the real
condition name, exactly which dashboard target(s) that selection sets
(e.g., "Target Daily Sodium limit: 2,300 mg"), the real government/
clinical source behind each, and a standing "educational baseline, not a
substitute for a physician's prescription" disclaimer. Every number and
citation is read live from `content/condition-rules.json` — the same data
the deterministic engine (`engine/evaluator.ts`) actually evaluates
against — via a new pure function, `engine/conditionEducation.ts`, so this
disclosure can never drift from real app behavior the way separately
hand-authored copy could. Wired into `ConditionPicker`, which
`OnboardingStack` and `SettingsStack` both already mount identically, so
onboarding's first pass and Settings' post-onboarding editing get the same
behavior automatically. See `app/README.md` "Condition Education notes"
for the full decision trail, including why flag/`requires_data` rules are
deliberately excluded (no numeric dashboard target to disclose) and how
multi-rule conditions (e.g., CKD's sodium/potassium/phosphorus) are
handled.

**FDA SaMD Educational Transparency, extended to Symptoms (2026-07-24):
code complete and verified via Jest.** The owner's follow-up request: "do
the same for each of the symptoms, since they fall under the same
guidelines." `SymptomEducationModal` opens the moment a symptom is newly
logged — never on un-logging — via the same `getSymptomEducationContent`
data-derivation pattern as conditions, but reading
`content/nutrient-reference-values.json` (the general-population DRI
reference `engine/symptomCorrelation.ts` actually checks tracked intake
against) rather than condition-rules.json, since logging a symptom never
changes a dashboard number itself — engine/symptomCorrelation.ts always
uses the general reference regardless of active conditions. Copy is
deliberately framed as a correlation the app will watch for ("General
Daily Fiber target: 28 g," "Fiber is commonly associated with this
symptom") rather than a target being set, with evidence-strength hedging
per rule (weak evidence: "Some evidence associates...") and a standing
"educational correlation, not a diagnosis" disclaimer — both required by
the PRD's own Story 6 constraint that symptom correlation never claims
causation. Red-flag symptoms (excessive thirst/frequent urination,
unexplained rapid weight loss) show no modal at all, since they carry no
nutrient rule by construction. Wired into `SymptomChecklist`, reused
identically by `OnboardingStack` and `SettingsStack` the same way
`ConditionPicker` is. A shared `engine/nutrientUnits.ts` helper (unit
inferred from each nutrient key's own naming suffix) now backs both this
and the condition modal, replacing conditionEducation.ts's own
previously-duplicated unit table. See `app/README.md` "Condition
Education notes" for the full decision trail, including a documented
correction: the owner's original mockup illustrated hypertension's sodium
threshold as 1,500mg, but the app's actual configured rule is 2,300mg —
this feature deliberately discloses the real configured value, never the
mockup's illustrative one.

## Repo layout

```
/app        # React Native client (Phase 1+)
/backend    # Lambda source — thin USDA/Bedrock proxy, no business logic (Phase 6+)
/infra      # AWS CDK app (TypeScript) — Secrets Manager, Lambda + API Gateway, Cognito
/plans      # PRD, implementation plan, design guide, architecture doc
```

## Tooling

- **Package manager:** npm workspaces (`app`, `backend`, `infra`)
- **Language:** TypeScript strict mode everywhere — client, backend, infra
- **Client:** Expo (managed) + React Navigation + WatermelonDB (SQLite)
- **IaC:** AWS CDK (TypeScript), region `us-east-1`

## Getting started

```bash
npm install                    # installs all workspaces
npm run infra:synth            # renders CloudFormation locally, no AWS credentials needed
npm run app:test               # runs the RN client's Jest suites, no AWS/simulator needed
npm run app:typecheck
```

Deploying requires AWS credentials — see `infra/README.md` for the full
prerequisite checklist and deploy commands. Running the client on a real
simulator/emulator has its own prerequisites — see `app/README.md`.
