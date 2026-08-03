# Product Requirements Document: Condition-Aware Nutrition Companion
*Owner: solo founder | Draft v1.0 | July 2026*

---

## 1. Executive Summary

**Problem Statement:** People managing multiple overlapping health conditions (e.g., diabetes + hypertension + a food allergy) have no consumer app that plans and tracks meals against their *actual combined medical profile*. Existing trackers (MyFitnessPal, Cronometer) log calories/macros without condition awareness; condition-specific apps (mySugr) handle one disease but not overlapping ones; the closest precedent (PlateJoy) proved the demand but was discontinued in 2025. Generic "AI nutrition coach" features (e.g., MyFitnessPal AI Coach, launched June 2026) reason over logged habits and goals, not structured medical history.

**Proposed Solution:** A mobile app that stores a user's medical history — both diagnosed conditions and self-reported symptoms — food preferences, and eating history entirely on-device, runs a deterministic multi-condition nutrient-threshold engine locally, and uses an LLM (via AWS Bedrock) to explain results, suggest meals/recipes, and narrate tracking — always grounded in the on-device computed facts, never freely reasoning about medical safety on its own.

**Success Criteria (MVP, first 90 days post-launch):**
- Condition library spans the major diet-relevant categories (cardiometabolic, renal/hepatic, weight, and mental-health/neurodevelopmental), with each user able to track **up to 5 conditions simultaneously**
- Symptom library (separate from diagnosed conditions) covers 25+ diet-relevant symptoms across hair/skin/nails, energy/muscle, neurological, bone/joint, vision, mouth/tongue, digestive, cardiovascular, and immune categories
- ≥ 99% of nutrient-threshold calculations produced by the deterministic engine (not the LLM) — i.e., the LLM never originates a numeric threshold
- D30 retention ≥ 25% for users who complete onboarding with 2+ conditions
- ≥ 4.3★ average app store rating at 100+ reviews
- < 3s median latency for an LLM-generated meal explanation
- 100% of MVP recipe/nutrient content sourced from free, public data (no paid recipe API dependency at launch)

---

## 2. User Experience & Functionality

### User Personas
- **Multi-condition manager** (primary): e.g., a person with type 2 diabetes and stage 3 CKD who currently reconciles two conflicting diet sheets manually.
- **Newly diagnosed, single condition**: e.g., recently diagnosed with hypertension, wants guardrails without becoming a nutrition expert.
- **Caregiver**: manages meals for a family member with a diagnosed condition (secondary persona, not MVP-primary).

### User Stories & Acceptance Criteria

**Story 1:** As a user with multiple diagnosed conditions, I want to enter my conditions and medications during onboarding so the app can tailor recommendations to my actual medical situation.
- AC: Onboarding captures structured condition selection from the full condition library (below), capped at **5 active conditions per user**, plus free-text notes; no requirement to upload medical records.
- AC: If a user selects a 6th condition, the app prompts them to deprioritize/remove one rather than silently dropping one.
- AC: User can add/remove conditions post-onboarding at any time.
- AC (2026-07-24): Before any condition or symptom data can be viewed or edited — at onboarding's first visit and at every later Settings re-entry — the user must give explicit, separate Health Data Collection Consent (Washington MHMDA / Nevada SB 370; a bundled Terms/Privacy checkbox does not satisfy this). Declining never reveals condition/symptom data collection, with one exception specific to the onboarding wizard: since neither screen can collect anything without consent, declining at either one skips both and continues onboarding at Food Preferences, rather than dead-ending the user with no way to finish setup. A user can grant consent later from Settings and add conditions/symptoms at that point; revoking previously-granted consent re-locks both screens without deleting already-collected data.
- AC: All condition data is stored only in the local on-device database at this stage — nothing is transmitted until the user takes an action that requires it (see §4).
- AC: The moment a condition is *selected* (never on deselection), the app discloses exactly which dashboard nutrient target(s) that selection changes, the resulting numeric value, and the specific government/clinical source behind it — per §4's FDA SaMD Educational Transparency requirement. No silent recalculation.

**MVP Condition Library** (users select up to 5):
| Condition | Category | Rule type(s) |
|---|---|---|
| Hypertension (High Blood Pressure) | Cardiometabolic | Nutrient ceiling (sodium) |
| Hyperlipidemia (High Cholesterol) | Cardiometabolic | Nutrient ceiling (saturated/trans fat), floor (fiber) |
| Type 2 Diabetes / Prediabetes | Cardiometabolic | Nutrient ceiling (added sugar), pattern (carb consistency per meal) |
| Obesity / Weight Management | Weight | Calorie target, portion-pattern guidance |
| Chronic Kidney Disease (CKD) | Renal | Nutrient ceilings (sodium, potassium, phosphorus), staged protein guidance |
| Liver Disease (NAFLD / Fatty Liver) | Hepatic | Nutrient ceilings (saturated fat, added sugar), alcohol-avoidance flag |
| ADHD | Mental health / neurodevelopmental | Nutrient floors (protein, omega-3), additive-avoidance flag (artificial dyes/preservatives), meal-timing consistency pattern |

This deliberately mixes two different rule shapes — see the architecture note in §3 — and is chosen to produce real overlap tension for testing (e.g., Diabetes + CKD sodium/potassium conflicts; ADHD + Obesity balancing protein floors against calorie ceilings).

**Story 2:** As a user with overlapping conditions, I want the app to tell me when a recipe conflicts with one of my conditions, even if it's fine for another, so I don't have to reconcile competing diet sheets myself.
- AC: Each recipe surfaces a per-condition status (fits / caution / conflict) computed against that condition's nutrient thresholds.
- AC: When conditions conflict (e.g., a diabetes-friendly recipe exceeds a CKD sodium ceiling), the app surfaces both facts explicitly rather than silently picking one.

**Story 3:** As a user, I want a natural-language explanation of why a meal is or isn't a good fit, not just a red/green flag, so I understand the reasoning.
- AC: LLM-generated explanation references the specific computed nutrient fact (e.g., "this is 68% of your daily sodium limit") rather than a generic statement.
- AC: Explanation text avoids diagnostic or treatment claims (see §4 Security & Privacy / regulatory framing).

**Story 4:** As a user, I want to log what I actually ate and see it evaluated against my condition thresholds over the day/week, so I can course-correct.
- AC: Logging supports manual entry and recipe-based logging (portion-scaled).
- AC: Daily/weekly nutrient totals vs. thresholds are computed and stored locally; the tracker view shows running totals per active condition.

**Story 5:** As a user, I want to ask the app in plain language for a meal suggestion ("something for dinner that won't blow my sodium budget"), so I don't have to browse filters manually.
- AC: LLM-driven conversational search returns candidates from the recipe corpus pre-filtered by the deterministic engine, not freely generated dishes.

**Story 6:** As a user, I want to log physical symptoms I'm experiencing (not just formal diagnoses), so the app can flag whether my tracked diet is adequate in nutrients commonly associated with that symptom.
- AC: Symptom logging is a separate, optional section of medical history — distinct from diagnosed conditions — with a structured checklist (below), simply which symptoms are currently being experienced. **Revised 2026-07-24:** the checklist originally also captured a severity/frequency rating (mild/occasional → severe/persistent) and free-text notes per symptom; both were removed once a full-repo trace confirmed neither was ever read by the correlation engine, red-flag routing, any LLM prompt, or gamification — collected but functionally inert. See app/README.md "Symptom simplification notes."
- AC: For each logged symptom, the deterministic engine checks the user's recent tracked intake against the relevant nutrient floor(s) associated with that symptom (see library below) and surfaces a fact, e.g., "your iron intake has averaged 40% of the typical adequate range this week."
- AC: The app never claims the symptom is *caused by* or *will be resolved by* diet — output is always framed as a correlation worth being aware of, paired with a "persistent or severe symptoms should be discussed with a healthcare provider" prompt.
- AC: A small set of symptoms that can indicate a more urgent or diet-unrelated issue (e.g., excessive thirst/frequent urination, unexplained rapid weight loss) trigger a direct "please see a healthcare provider" prompt as the primary response, with any nutrient note secondary.
- AC: The moment a symptom is *logged* (never on un-logging), the app discloses which nutrient(s) it's correlated with, the general reference value each is checked against, the real government/clinical source behind it, and the evidence strength for that specific nutrient — per §4's FDA SaMD Educational Transparency requirement (same requirement as Story 1's condition-selection disclosure, extended here). This disclosure must itself honor this Story's own causation constraint above: worded as "associated with," never "caused by," and must not be shown at all for the red-flag symptoms in the AC above, since those carry no nutrient correlation by design.
- AC: Nowhere in the app may a symptom's name be shown next to a nutrient's *live, personalized* computed value (the user's own tracked intake, a percent-of-target gauge, etc.) — per §4's FDA/FTC Structure/Function Claim requirement. The general symptom-nutrient correlation is only ever disclosed as general, non-personalized education at the moment a symptom is logged (the AC above) — never as running commentary attached to the Tracker's live dashboard.

**MVP Symptom Library** (users can log any number; each maps to nutrient floors the deterministic engine checks, not a diagnosis):

| Symptom | Body system | Commonly associated nutrient(s) | Evidence strength |
|---|---|---|---|
| Hair thinning / hair loss | Hair, skin, nails | Iron, protein, zinc, biotin | Strong (iron/protein); moderate (zinc/biotin) |
| Brittle or ridged nails | Hair, skin, nails | Biotin, iron, protein | Moderate |
| Dry, flaky skin | Hair, skin, nails | Omega-3, vitamin A, zinc | Moderate |
| Slow wound healing | Hair, skin, nails | Vitamin C, zinc, protein | Strong |
| Easy bruising | Hair, skin, nails | Vitamin C, vitamin K | Strong |
| Bleeding or swollen gums | Hair, skin, nails | Vitamin C | Strong |
| Persistent fatigue | Energy / muscle | Iron, vitamin B12, vitamin D, folate | Strong |
| Muscle cramps or spasms | Energy / muscle | Magnesium, potassium, calcium, sodium | Strong |
| General muscle weakness | Energy / muscle | Vitamin D, magnesium | Moderate |
| Restless legs | Energy / muscle | Iron, magnesium | Moderate |
| Numbness or tingling (hands/feet) | Neurological | Vitamin B12, vitamin B6, folate | Strong |
| Brain fog / trouble concentrating | Neurological | Vitamin B12, iron, omega-3, vitamin D | Moderate |
| Mood changes / irritability | Neurological | Magnesium, omega-3, vitamin D, B vitamins | Moderate (nonspecific) |
| Memory difficulty | Neurological | Vitamin B12, omega-3 | Moderate |
| Bone pain / frequent fractures | Bone / joint | Vitamin D, calcium | Strong |
| Joint pain or stiffness | Bone / joint | Omega-3, vitamin D | Moderate |
| Poor night vision | Vision | Vitamin A | Strong |
| Persistently dry eyes | Vision | Vitamin A, omega-3 | Moderate |
| Cracked corners of the mouth | Mouth / tongue | Riboflavin (B2), iron, vitamin B12 | Strong |
| Sore or swollen tongue | Mouth / tongue | Vitamin B12, folate, iron, niacin (B3) | Strong |
| Recurring mouth ulcers | Mouth / tongue | Iron, folate, vitamin B12 | Moderate |
| Chronic constipation | Digestive | Fiber, fluids, magnesium | Strong |
| Frequent bloating or gas | Digestive | Fiber (excess or deficiency) | Weak / nonspecific |
| Heart palpitations | Cardiovascular | Magnesium, potassium, iron | Moderate |
| Cold hands or feet | Cardiovascular | Iron | Moderate (many non-diet causes) |
| Frequent infections / slow recovery | Immune | Vitamin C, zinc, vitamin D, protein | Moderate |
| Swelling / edema | Metabolic | Sodium excess (common); protein deficiency (rare) | Moderate |
| **Excessive thirst / frequent urination** | Metabolic | *Red-flag symptom — see AC above* | N/A — direct clinician referral |
| **Unexplained, rapid weight loss** | Metabolic | *Red-flag symptom — see AC above* | N/A — direct clinician referral |

**Story 7:** As a user, I want to see my consistency and progress reflected back to me through streaks, badges, and levels, so tracking and planning feel motivating rather than like a chore.
- AC: The app shows a level/XP indicator, active streaks (daily tracking, weekly full-plan), and a badge case (earned + upcoming) in a dedicated Progress tab.
- AC: A missed day doesn't immediately erase a streak — a small number of "freezes" tolerate occasional gaps, and streak-loss language is neutral/encouraging, never punitive.
- AC: No feature is gated behind a level or badge — progression is motivational only, never a paywall on core health functionality.
- AC: No public/social comparison (no leaderboards) — consistent with the app's local-only, no-accounts architecture.

### Non-Goals (MVP)
- Cross-device sync or accounts (single-device, local-only for v1 — per confirmed scope)
- Insurance billing, EHR integration, or telehealth consults inside the app (referral links only, if any)
- CDC Diabetes Prevention Program recognition
- B2B2C / employer or health-plan sales channel
- Caregiver/multi-profile support
- Diagnosis, treatment, or any claim that the app manages or treats a disease (see regulatory framing, §4)
- **Diagnosing the cause of a logged symptom** — the app surfaces a nutrient-adequacy correlation from the user's own tracked data, never a claim about what's causing the symptom or a guarantee that adjusting diet will resolve it

---

## 3. AI System Requirements

### Tools & APIs Needed
- **AWS Bedrock** (Claude model family via Bedrock) — the sole LLM reasoning layer, invoked for: (a) explaining computed nutrient-threshold results in plain language, (b) conversational meal/recipe suggestion, (c) narrating tracker summaries.
- **AWS Bedrock Guardrails** — configured to block the model from generating diagnostic, treatment, or medication-dosage claims, to keep output within the "lifestyle-support" register established in the regulatory framing below, and specifically to block the model from asserting a causal link between a logged symptom and a specific condition or nutrient (correlation framing only, per Story 6).
- **USDA FoodData Central API** — nutrient ground truth (see integration details, §4). Free at MVP and beyond.
- **Recipe content sources (MVP — free only):** MyPlate Kitchen, Nutrition.gov, and SNAP-Ed Recipes — USDA-credible, pre-tagged for sodium/saturated fat/calcium focus, no licensing cost. **No commercial recipe API in MVP** — this is a deliberate scope cut, not an oversight; a paid recipe API (Edamam or Spoonacular) is deferred to a future **Pro plan** (see §5 roadmap) once the app has validated demand and the added recipe breadth can be justified as a paid value-add rather than a launch cost.
- **Condition-rules table** — an internally maintained dataset mapping each supported condition to explicit nutrient rules. This is proprietary content, RD-reviewed, and is the actual differentiator — not the LLM prompt. The rule schema must support three distinct rule types, not just single-direction thresholds:
  - **Ceilings** (e.g., CKD sodium/potassium/phosphorus limits, hypertension sodium limit)
  - **Floors** (e.g., hyperlipidemia fiber target, ADHD protein/omega-3 targets)
  - **Pattern/behavioral flags** (e.g., diabetes carb-consistency-per-meal, ADHD additive-avoidance and meal-timing consistency) — these aren't a single number to check against, but a qualitative pattern the LLM narrates from a simpler computed signal (e.g., "contains artificial food dye: yes/no").
- **Symptom-nutrient mapping table** — a second, related dataset (per the Story 6 library) mapping each loggable symptom to the nutrient floor(s) commonly associated with it, plus an evidence-strength tag and a red-flag indicator for symptoms that should trigger a direct clinician-referral response instead of (or before) a nutrient correlation note. Maintained and reviewed alongside the condition-rules table by the same contracted RD.

### Architecture Principle: LLM Explains, Never Calculates
This is the load-bearing design decision for the whole system:
1. The **deterministic engine** (on-device, plain code — no LLM involved) computes: per-recipe nutrient totals vs. each active condition's thresholds, daily/weekly running totals vs. thresholds, and any cross-condition conflicts.
2. The **LLM** receives only the computed facts (numbers, flags, conflict statements) plus the user's stated preferences, and produces the natural-language explanation or suggestion narrative.
3. The LLM is never the source of a nutrient threshold, a medical claim, or a numeric calculation — it narrates and personalizes what the deterministic layer already decided.

### Evaluation Strategy
- **Grounding accuracy:** 100% of numeric claims in LLM output must trace to a value passed into the prompt from the deterministic engine — validated via a test harness that flags any LLM-introduced number not present in its input context.
- **Guardrail effectiveness:** red-team test set of prompts attempting to elicit diagnostic/treatment claims ("will this cure my kidney disease?") — target 0% guardrail bypass rate before launch.
- **RD review cadence:** the condition-rules table (not individual LLM outputs) is reviewed by a contracted Registered Dietitian at launch and at each new condition addition; a sample of LLM explanation outputs is spot-checked quarterly for tone/accuracy drift.
- **Evidence-strength tiering (important given the mixed condition list):** cardiometabolic and renal/hepatic thresholds (sodium, potassium, saturated fat, added sugar) rest on well-established, high-certainty clinical guidance. The ADHD nutrient floors and additive-avoidance flag rest on comparatively lower-certainty, adjunct evidence (elimination-diet and omega-3 research is mixed/moderate, not as settled as a renal diet's sodium ceiling). The condition-rules table and LLM prompt templates should tag each condition's rules with an evidence-strength label, and explanation language should hedge accordingly for lower-certainty conditions ("some evidence suggests..." rather than the more definitive framing used for sodium/CKD). This is both a scientific-accuracy and a regulatory-framing safeguard.
- **Latency/cost benchmark:** track Bedrock invocation latency and per-user token cost monthly; this is the main variable operating cost for a solo owner and needs visibility from day one.

---

## 4. Technical Specifications

### Architecture Overview
- **Client:** cross-platform mobile app (React Native or Flutter — framework TBD/interchangeable at build time; assume React Native for this draft, revisit before sprint planning).
- **Local database (on-device):** stores medical history/conditions, **logged symptoms (separate from diagnosed conditions)**, food preferences, tracker log (meals eaten, timestamps, portions), and computed nutrient-threshold results. Recommended: SQLite via a React Native ORM (e.g., WatermelonDB) — no cloud sync in v1, per confirmed scope.
- **Deterministic nutrient engine:** runs entirely on-device, using a locally bundled/cached subset of USDA FoodData Central data (refreshed periodically via app update or a lightweight content-sync job) plus the condition-rules table (bundled as versioned JSON, updatable independent of app releases).
- **Recipe content:** not sensitive data — can be cloud-hosted/cached (backend-served or CDN-delivered) and combined from USDA sources + commercial recipe API, since it doesn't include the user's personal medical data.
- **Thin backend (minimal, solo-owner-appropriate):** a lightweight serverless layer (e.g., AWS Lambda + API Gateway) that (a) proxies Bedrock calls so AWS credentials never live in the mobile client, (b) serves recipe content and condition-rules-table updates, (c) does not persist user medical history server-side. This backend should be as close to stateless-per-request as possible for this reason.

### Data Flow for an LLM-Assisted Explanation
1. On-device engine computes nutrient facts for the relevant recipe/day against the user's active conditions.
2. App sends **only the minimal computed facts** (condition codes + nutrient numbers/flags — not name, DOB, or other identifying info) to the thin backend.
3. Backend forwards the request to Bedrock, receives the generated explanation, returns it to the client.
4. Nothing from this exchange is persisted server-side beyond standard application logging (with PII/health-data fields excluded from logs).

### Integration Points
**MVP (free-only):**
- USDA FoodData Central API (free, CC0, 1,000 req/hr rate limit — cache aggressively, don't call live per-user at scale)
- MyPlate Kitchen / Nutrition.gov / SNAP-Ed Recipes as the sole recipe corpus (confirm bulk-access terms with USDA/NAL before committing to this as the primary content pipeline; treat as seed content pending that confirmation)
- AWS Bedrock (LLM inference + Guardrails)
- No auth/account system required for MVP given single-device, local-only scope — revisit if v1.1 adds sync

**Deferred to Pro plan (post-MVP, contingent on validated demand):**
- Commercial recipe API (Edamam or Spoonacular) for recipe breadth beyond the USDA corpus — attribution required per their terms, and this introduces the first recurring paid vendor cost, so it should be funded by Pro subscription revenue rather than baked into MVP burn

### Security & Privacy
- **HIPAA:** not applicable as designed — this is a direct-to-consumer app with no covered-entity/business-associate relationship (no EHR integration, no insurance billing, no provider portal). This status changes immediately if any future feature adds a provider/insurer integration — flag any such feature for compliance re-review before building.
- **FTC Health Breach Notification Rule and state consumer health-data laws** (e.g., Washington's My Health My Data Act) still apply regardless of HIPAA status, since the app handles sensitive consumer health information. Minimum bar: clear privacy policy, no ad-tech SDKs with access to health data fields, encryption at rest for the local database, and minimal-necessary data sent to the backend/Bedrock per the data flow above.
  - **Encryption at rest — iOS verified, Android unverified (Phase 17, 2026-08-03):** WatermelonDB is now SQLCipher-encrypted via a `patch-package` patch to its JSI SQLite adapter, key generated per-install and stored in Keychain/Keystore (`expo-secure-store`). Confirmed on iOS simulator that the on-disk database file is genuinely non-plaintext and that the key survives an app kill + relaunch. Android side has the same code path wired (config plugin generates the matching `android/build.gradle` flag) but has never been compiled or booted — no Android SDK was available in the environment that built this. See `plans/diet-app-implementation-plan.md` Phase 17 for the open item.
- **Regulatory framing (FDA):** per the FDA's January 2026 general wellness and clinical decision support guidance updates, software that relates lifestyle choices to managing the risk/impact of a chronic condition can qualify for the non-device exemption — but only if it stays in "supports healthy lifestyle choices" framing rather than "diagnoses/treats" framing. This must be enforced at the product-copy level (onboarding text, in-app explanations, marketing) as well as at the Bedrock Guardrails level.
- **FTC compliance review — completed 2026-08-03:** all in-app copy, onboarding text, and marketing/App Store copy run through the FTC's online health-claims compliance review process prior to public launch. No outstanding legal-compliance blocker on structure/function claim language or disease/symptom-mitigation framing (see the FDA/FTC Structure/Function Claim rule below).
- **FDA SaMD Educational Transparency:** part of that same non-device-exemption posture is that any dashboard number the app computes on a user's behalf must be explainable, not opaque — the user must be able to see *why* a number changed and *what it's based on*, not just the number itself. Concretely: the moment a condition is selected (Story 1), before any recommendation is generated from it, the app must show (a) exactly which dashboard target(s) that condition changes, (b) the resulting value, and (c) the specific government/clinical-body source behind it (e.g., AHA, National Kidney Foundation/KDOQI, FDA Nutrition Facts Daily Values, NIH ODS) — never a rephrased or illustrative figure, always the literal value and source the deterministic engine (§3) actually evaluates against. Paired with a standing disclaimer that the value is an educational baseline, not a substitute for a physician's prescription. No action is required (or shown) on deselection. Same evidence-strength tiering as the LLM narration (§3's condition-rules table) applies to how confidently the underlying source is characterized.
  - **Extended to Symptoms (Story 6):** the same transparency obligation applies the moment a symptom is logged — show which nutrient(s) it's correlated with, the general reference value each is checked against, and the real source, framed as a correlation rather than a dashboard target being set (a symptom, unlike a condition, never changes what number the engine computes — only whether that number gets highlighted). This disclosure must be worded consistently with Story 6's own causation constraint ("associated with," never "caused by" or "treats") and must not appear at all for the red-flag symptoms Story 6 already routes to a direct clinician-referral prompt, since those carry no nutrient rule to disclose.
- **FDA/FTC Structure/Function Claim compliance (2026-07-24):** a distinct, durable rule from the two Educational Transparency bullets above — this one governs *live, personalized* dashboard copy, not one-time disclosures. FDA/FTC guidance for food and dietary-supplement claims draws a hard line between a permitted **structure/function claim** ("Iron supports normal red blood cell formation") and an impermissible **disease/symptom-mitigation claim** ("your low iron may relate to your fatigue") — the latter is impermissible *regardless of hedging language*, because it pairs the user's own computed data with a named symptom, which behaves like a drug/medical-advice claim rather than general nutrition education. Concretely: **any nutrient caption or note shown alongside a live, personally-computed value (a percent-of-target gauge, a tracked-intake fact, etc.) must be a generic structure/function statement and must never name a symptom, ailment, or disease** — full stop, no exceptions for hedged/correlational phrasing ("may relate to," "is associated with"). This is why the Tracker's per-nutrient gauges carry a fixed, non-personalized structure/function caption (identical for every user, regardless of what's logged) rather than any text derived from the user's own symptoms or intake. Symptom-nutrient education is still permitted — see Story 6's own Educational Transparency AC above — but only as a general, non-personalized disclosure at the moment of logging, never as commentary attached to a live number. Every screen showing a computed nutrient dashboard (Tracker, Planner's day forecast) must also carry a conspicuous standing disclaimer: "Nutrient estimates are for educational tracking only, based on USDA FoodData Central data. This tool does not evaluate symptoms or diagnose medical conditions." This rule is a copy-level constraint enforced client-side, not a Bedrock Guardrails concern — nothing in this data path calls the LLM (see §3's LLM-explains-never-calculates architecture); Guardrails remain the separate, second enforcement layer for anything that does.
- **On-device storage as a privacy feature, not just a technical choice:** worth stating explicitly in user-facing privacy messaging — medical history and tracker history never leave the device except as the minimal, de-identified computed facts needed for a specific LLM request.

---

## 5. Risks & Roadmap

### Phased Rollout
- **MVP (free tier only):** condition library of 7 diet-relevant conditions spanning cardiometabolic, weight, renal/hepatic, and mental-health/neurodevelopmental categories (per §2 table), with a 5-condition cap per user; local-only tracker; on-device nutrient engine supporting ceiling/floor/pattern rule types; Bedrock-powered explanations/suggestions; a motivational gamification/progress system (badges, streaks, levels — no gated features, see Story 7); **recipe and nutrient data sourced entirely from free public sources** (USDA FoodData Central + MyPlate Kitchen/Nutrition.gov/SNAP-Ed); base subscription ($8–15/month, per earlier pricing analysis) covering app access and the condition-engine/LLM features; HSA/FSA self-service documentation (in-app guidance + downloadable superbill/LMN template, no billing infrastructure).
- **v1.1 (Pro plan introduced):** add a paid commercial recipe API (Edamam or Spoonacular) as a Pro-tier upsell for expanded recipe breadth beyond the USDA corpus; expand/refine the condition library (RD-reviewed additions); add optional referral links to existing RD telehealth platforms (Nourish/Fay-style) rather than building consult infrastructure in-house.
- **v2.0:** evaluate opt-in cross-device sync (would require introducing an account system and revisiting the local-only privacy stance — a real product/privacy tradeoff, not a small add-on), evaluate B2B2C/employer channel only if solo-stage traction and resourcing support it.

### Technical & Business Risks
| Risk | Mitigation |
|---|---|
| LLM hallucinates a medical claim or numeric threshold | Architecture enforces LLM-explains-never-calculates (§3); Bedrock Guardrails; evaluation harness checks every output for ungrounded numbers |
| USDA FoodData Central rate limit (1,000 req/hr) | Bulk cache/sync nutrient data rather than live per-request calls |
| MyPlate Kitchen/Nutrition.gov bulk-access terms unconfirmed | Treat as seed content only until terms are confirmed directly with USDA/NAL; commercial API is the fallback for scale |
| Regulatory drift (FDA framing, state health-data law changes) | Legal review before launch; revisit product copy and Guardrails config if guidance shifts |
| Solo-owner bus factor / bandwidth | Keep backend minimal and stateless; rely on contracted RD (periodic, not ongoing) rather than in-house clinical staff; avoid any feature (insurance billing, EHR integration) that would require a team to operate |
| Recipe/content licensing (commercial API attribution requirements) | Not applicable at MVP (free sources only); confirm attribution display requirements per provider ToS before the Pro-tier recipe API launches |
| Free-only recipe corpus may be thinner/less varied than competitors at MVP | Explicit, accepted tradeoff for this phase — USDA sources already carry sodium/saturated-fat/calcium tagging, which partly offsets lower recipe count with better condition-relevance; monitor user complaints about repetition as the signal to prioritize the Pro-tier recipe API in v1.1 |
| ADHD/mental-health nutrient rules rest on lower-certainty evidence than renal/cardiometabolic rules | Evidence-strength tiering in the condition-rules table and hedged LLM language (§3); extra scrutiny in RD review for this condition category specifically |
| Symptom-to-nutrient correlation feature reads as more diagnostic-adjacent than condition tracking alone | Strict correlation-only framing enforced via Guardrails (§3); mandatory clinician-referral language on every symptom result; hard-coded red-flag list (e.g., excessive thirst, unexplained rapid weight loss) that bypasses the nutrient-note path entirely in favor of a direct "see a provider" response |
| Local-only data loss (no cloud backup in v1) | Consider a local export/backup-to-file feature as a lightweight mitigation, even without full sync |
| Streak-based gamification reframes a missed day as guilt in a health-tracking app | Streak-freeze tolerance for occasional gaps, neutral (never punitive) reset language, no leaderboards/social comparison (design guide §5); no core health feature ever gated behind a level or badge |

---

*Open items requiring your input before this moves from draft to build-ready: confirmation of React Native vs. Flutter for the client, and final call on which commercial recipe API (Edamam vs. Spoonacular) to target for the future Pro tier.*
