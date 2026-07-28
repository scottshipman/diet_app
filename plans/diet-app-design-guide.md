# Design Plan & Style Guide: Condition-Aware Nutrition Companion

> Companion to `diet-app-prd.md` and `diet-app-implementation-plan.md`. This document covers UX flows, visual style, gamification mechanics, notification strategy, and usability guidance for the React Native build.

**Confirmed direction (from stakeholder input — do not deviate without checking in):**
- Visual tone: **energetic & motivating** — vibrant, playful, leans into gamification
- Design system: **custom unified brand system** — identical look on iOS and Android, not platform-native conventions
- Accessibility target: **WCAG AA baseline**
- Gamification depth: **full progression system** — badges + streaks + levels/points
- "Plan your week" notification cadence: **user-configurable**, no hardcoded default — must be surfaced as a setting from first use, not bolted on later
- Dark mode: **not in v1** — light theme only

---

## 1. Design Plan (UX Flows)

### 1.1 Onboarding: Assessment, Symptom, and Preference Forms

**Flow:** a multi-step wizard, not one long form. Each step is independently save-and-resume — a user who quits mid-onboarding returns to exactly where they left off, not the start.

1. **Welcome / value framing** — one screen, no data entry, sets expectations ("this app is a lifestyle support tool, not a diagnosis or treatment").
2. **Conditions step** — select up to 5 from the MVP condition library (multi-select chips, grouped by category: Cardiometabolic, Weight, Renal/Hepatic, Mental Health). Selecting a 6th triggers an in-context prompt to deprioritize one, not a blocking error. **Gated behind Health Data Collection Consent** (Washington MHMDA / Nevada SB 370, 2026-07-24): before this step (or the Symptoms step below) can collect anything, the user must explicitly consent — a two-button "I Consent" / "I Do Not Consent" choice, neither pre-selected. Declining skips both Conditions and Symptoms and continues onboarding straight at Food Preferences, rather than dead-ending the wizard — neither screen has anything left to do without consent. The user can grant consent later from Settings. **Every time a condition is newly selected** (never on deselection, and never merely from entering the deprioritize prompt — only once a selection actually takes effect), an FDA SaMD Educational Transparency modal opens before anything else: "{Condition name} Tracking Profile," the exact dashboard target(s) that condition sets (e.g., "Target Daily Sodium limit: 2,300 mg"), the real government/clinical source behind each (verbatim from the condition-rules table, never paraphrased), and a standing "educational baseline, not a substitute for a physician's prescription" disclaimer. Requires an explicit "Got it" tap to dismiss — no auto-dismiss, no tap-outside — and this same behavior applies wherever `ConditionPicker` is mounted, including Settings' post-onboarding editing, not just first-time onboarding.
3. **Symptoms step** — optional, clearly marked skippable. Checklist grouped by body system (Hair/Skin/Nails, Energy/Muscle, Neurological, Bone/Joint, Vision, Mouth/Tongue, Digestive, Cardiovascular, Immune). **Revised 2026-07-24:** originally also had a severity/frequency segmented control (Occasional/Frequent/Persistent) and a free-text note per selected symptom; both were removed — a full-repo trace confirmed neither was ever read by the correlation engine, red-flag routing, or any downstream logic, so the checklist is now select/deselect only. See app/README.md "Symptom simplification notes." **Every time a symptom is newly logged** (never on un-logging), the same FDA SaMD Educational Transparency pattern from the Conditions step opens, adapted for a correlation rather than a set target: "{Symptom name} — Nutrient Watchlist," the general reference value for each nutrient it's associated with (e.g., "General Daily Fiber target: 28 g"), a short evidence-hedged association line (stronger evidence stated plainly, weaker evidence phrased as "some evidence associates..."), the real source, and a standing "educational correlation, not a diagnosis" disclaimer that also carries the "persistent or severe symptoms should be discussed with a healthcare provider" language from this step's own Story 6 requirement. Never shown for the two red-flag symptoms (excessive thirst/frequent urination, unexplained rapid weight loss) — those carry no nutrient correlation by design. Same explicit "Got it" dismiss, no auto-dismiss/tap-outside, as the Conditions step's modal.
4. **Food preferences step** — dietary pattern (omnivore/vegetarian/vegan/pescatarian/etc.), allergies/intolerances, disliked ingredients (free-form tag input), cooking time/equipment preferences (reuses the same filter concept as MyPlate Kitchen's cooking-equipment filters, per the earlier data-source research).
5. **Notification preferences step** — ask directly: which day/time for the weekly planning reminder, and whether meal check-in prompts are wanted at all (see §4). This is a first-class onboarding step, not a buried settings toggle, given the "user-configurable, no default" requirement.
6. **Summary/confirmation** — plain-language recap of everything entered, with an edit link back to any step. Tapping **Finish** marks onboarding complete regardless of whether any condition was ever selected (2026-07-24) — needed once declining consent became a legitimate way to reach this screen with zero conditions; without a completion signal independent of condition count, that user would be sent back to Welcome on every future launch. See app/README.md "Onboarding notes."

**Post-onboarding editing:** all four data types (conditions, symptoms, preferences, notification settings) are editable at any time from Settings, using the exact same step UI as onboarding — don't build a second "edit" UI, reuse the wizard steps as standalone editable screens.

### 1.2 Weekly Meal Planner

**Core object:** a 7-day × 4-slot grid (Breakfast / Lunch / Dinner / Snacks). This is the home screen for planning.

**Per-slot flow:**
1. Tap an empty slot → recipe suggestion sheet opens (bottom sheet, not full-screen navigation, to keep planning fast).
2. Sheet shows LLM-narrated suggestions pre-filtered by the deterministic condition engine (per the PRD architecture) — each suggestion card shows the recipe, a one-line "why this fits" explanation, and the fit/caution/conflict indicator per active condition.
3. User can: accept a suggestion (fills the slot), browse more (paginate/refresh suggestions), search directly (skip suggestions, go to full recipe search), or pick from their Cookbook (favorited recipes) via a tab within the same sheet.
4. Filled slots show a compact recipe card in the grid (image thumbnail, name, condition-fit indicator dot).

**Whole-week actions:** a persistent "Plan my week" entry point (empty-state CTA when the grid is mostly empty) that opens the suggestion sheet in a rapid-fire mode — accept/skip through all 28 slots quickly rather than tapping each individually. This is the flow the "plan a full week" badge is tied to.

**Shopping list generation:** a single "Generate shopping list" action, available once at least one slot is filled (not gated on a full week), producing a consolidated, de-duplicated ingredient list grouped by grocery category (produce, protein, dairy, pantry, etc.) with checkboxes. Portion-scale quantities are summed across all planned recipes for the week automatically.

### 1.3 Meal Tracker

**Distinct from the planner** — the planner is what you *intend* to eat, the tracker is what you *actually* logged. Both live in the app but are visually and navigationally distinct so users don't confuse "planned" with "eaten."

**Running Summary panel:** the top of the Tracker screen (both daily and weekly views) is a persistent summary panel, not just a scrollable list of logged meals. It surfaces four things at a glance:

1. **Consistency** — how many of the last 7 days had at least one logged meal (e.g., "6/7 days tracked"). This is a tracking-adherence metric distinct from the gamification streak counter in the Progress tab (§1.7) — related, but the Tracker's version is a plain factual stat, not framed as a game mechanic, since this screen's job is clarity, not motivation.
2. **Within-thresholds status** — a single rollup stat per active condition (e.g., "Within limits 5/7 days" for CKD sodium, shown per condition when the user has more than one active) plus a tap-through to the day-by-day breakdown. Pulls directly from the deterministic engine's existing per-day evaluations (Phase 3/5 of the implementation plan) — this is a new *view* of existing data, not a new calculation.
3. **Calories & macro breakdown** — total calories for the period, broken into protein / carbs / fat / fiber, shown as a stacked bar or donut (see the new Macro breakdown component in §2.5) rather than a plain number list, since the relative proportions matter as much as the totals.
4. **Vitamins & minerals** — a scannable list/grid of core micronutrients (see the expanded micronutrient set in §2.5's summary component) shown against the relevant reference value for each. **Two reference systems feed this, and both apply simultaneously:** where an active condition has an explicit floor/ceiling for a nutrient (per the condition-rules table), that stricter value is shown; for nutrients with no condition-specific rule, a general adequacy reference (USDA Dietary Reference Intake values, already available via FoodData Central) is used instead, so the summary isn't limited to only the handful of nutrients the 7 MVP conditions happen to govern. *(Flagging this as the assumption I'm making — say the word if you'd rather scope the micronutrient summary strictly to condition-relevant nutrients only, which would be a smaller build.)*

The summary panel is designed to double as the natural home for the symptom-to-nutrient correlation output (PRD Phase 9) — if a logged symptom's associated nutrient is trending low, that shows up as a highlighted row in this same micronutrient list rather than as a separate screen. **This highlighting must never name the symptom, and no row's caption may reference the user's own data** (PRD §4's FDA/FTC Structure/Function Claim requirement, added 2026-07-24 after a real compliance review): every row — regardless of whether a symptom flagged it — carries the same fixed, non-personalized structure/function caption describing that nutrient's normal biological role (e.g., "Iron supports normal red blood cell formation and oxygen transport"), never a sentence like "may relate to your logged fatigue." The row's inclusion in the grid is itself the only signal a symptom correlation contributed; there is no separate "Symptom notes" text box. A standing, conspicuous disclaimer sits under the grid at all times: "Nutrient estimates are for educational tracking only, based on USDA FoodData Central data. This tool does not evaluate symptoms or diagnose medical conditions." Same rule applies anywhere else this micronutrient-grid pattern is reused (e.g. the Planner's day forecast, §1.2).

- Logging entry points: (a) from a planned meal — one-tap "I ate this" confirming the planned recipe/portion, (b) manual entry for anything unplanned or different from what was planned, (c) from the meal-check-in push notification (§1.6).
- Below the summary panel, both daily and weekly views also include an LLM-generated plain-language recap of the period (e.g., "You're on track with sodium today, and your iron intake has been a bit low this week") and a visual tie-in to streak/badge progress (§1.7) — so the summary panel, the LLM recap, and gamification progress read as one connected system rather than three separate features bolted together.

### 1.4 Recipe Suggestion & Cookbook

- Every recipe card (in planner suggestions, search results, or tracker) has a favorite/save action (heart or bookmark icon) that adds it to the user's **Cookbook** — a persistent, searchable list of saved recipes, filterable by condition-fit and meal type.
- Cookbook recipes are prioritized (but not exclusive) in future planner suggestions — surfacing "you've saved this before" as a lightweight personalization signal, no ML required for MVP.

### 1.5 Navigation Map (Information Architecture)

Bottom tab bar, 5 tabs:
1. **Planner** (home/default tab) — the weekly grid
2. **Tracker** — daily/weekly logged nutrition view
3. **Cookbook** — saved recipes
4. **Progress** — badges, streaks, levels (see §1.7) — this is its own tab, not buried in settings, given the "full progression system" gamification depth
5. **Settings** — conditions/symptoms/preferences editing, notification preferences, data export, HSA/FSA doc

### 1.6 Push Notifications

Two distinct notification types with very different design treatment (see §4 for the full strategy):
- **Weekly planning reminder** — user-configurable day/time, set during onboarding step 5.
- **Meal check-in prompt** — triggered after a planned meal's typical time window has passed, asking "Did you have [recipe name] for [meal]?" with two quick-tap responses: "Yes" (one-tap confirm, logs it automatically) or "Not quite" (opens the manual log screen pre-scrolled to that meal slot).

### 1.7 Gamification System

Covered in full in §3, but the UX surface is: a **Progress tab** showing current level/XP bar, active streaks (daily tracking streak, weekly full-plan streak), and a badge case (earned + locked/silhouetted upcoming badges, to create forward motivation without being discouraging — see usability note in §5). Scoped as Phase 14 of `plans/diet-app-implementation-plan.md` (PRD Story 7), including the Tracker summary panel tie-in described in §1.3 — see that phase for the concrete XP amounts, level curve, and streak-freeze mechanic this section deliberately leaves qualitative.

---

## 2. Style Guide

### 2.1 Color Palette

Chosen to deliver the "energetic & motivating" direction while keeping WCAG AA contrast achievable — vibrant colors are used generously for gamification/accent moments, but body text and data always sit on carefully-checked neutral combinations.

| Role | Name | Hex | Usage notes |
|---|---|---|---|
| Primary brand | Sprout Green | `#1B8A5A` | Primary buttons, active nav state, primary brand moments. ~4.7:1 on white — safe for text down to body size. |
| Primary tint | Sprout Mist | `#E6F7EF` | Card backgrounds, selected-state fills. |
| Accent (energy) | Papaya | `#FF6B35` | CTA highlights, streak-flame icon, high-energy accents. **Icons/large text/backgrounds only** — contrast on white is borderline for small body text; pair with dark text on top of it, not the reverse. |
| Gamification accent | Zest Purple | `#7C3AED` | XP bar, level-up moments, premium/achievement framing. ~5.9:1 on white — safe for text. |
| Badge gold | Trophy Gold | `#FBBF24` | Badge icon backgrounds/borders only — not for text. |
| Success / Fits | Fits Green | `#2FA84F` | Condition-fit "fits" state — kept distinct from Sprout Green so brand color and status color aren't visually conflated. |
| Caution | Caution Amber | `#D97706` | Condition-fit "caution" state. Deliberately a deeper, more serious amber than Trophy Gold — must not be confused with a celebratory color. |
| **Alert / red-flag** | Alert Red | `#DC2626` | **Reserved exclusively for medical caution and red-flag symptom routing** (per PRD). Never used for gamification, streak-loss framing, or any playful context — this color's whole job is to read as unambiguously serious. |
| Background | Warm Paper | `#FAF9F6` | App background — warm off-white, not stark white, to soften the overall energetic palette. |
| Surface | Pure White | `#FFFFFF` | Cards, sheets, modals. |
| Text primary | Charcoal | `#1F2937` | Body text, headings. ~14:1 on Warm Paper/White. |
| Text secondary | Slate | `#6B7280` | Secondary/meta text. ~4.6:1 on White — meets AA at body size. |
| Border | Mist Gray | `#E5E7EB` | Dividers, input borders. |

**Contrast discipline:** every color pairing above is annotated with its intended use specifically because vibrant palettes are the most common source of AA failures. Before implementation, run every actual text/background pairing used in components through a contrast checker (e.g., a WCAG contrast tool) — the ratios above are directional, not a substitute for verifying the final rendered combination.

### 2.2 Typography

Two-typeface system: an energetic, rounded display face for personality, paired with a highly legible, numerically strong body face — nutrient data (percentages, gram counts, thresholds) needs to stay crisp even when the brand voice is playful.

- **Display / Headings:** Baloo 2 (rounded, geometric, free via Google Fonts, good RN/Expo font-loading support)
- **Body / UI / Data:** Inter (excellent legibility, strong tabular-figure support for nutrient numbers, free, widely supported)

| Style | Font | Size / Line height | Weight |
|---|---|---|---|
| Display | Baloo 2 | 32 / 40 | 700 |
| H1 | Baloo 2 | 28 / 34 | 700 |
| H2 | Baloo 2 | 22 / 28 | 600 |
| H3 | Inter | 18 / 24 | 700 |
| Body | Inter | 16 / 24 | 400 |
| Body Small | Inter | 14 / 20 | 400 |
| Caption | Inter | 12 / 16 | 500 |
| Numeric/Data | Inter (tabular figures) | matches context | 600 |

### 2.3 Spacing & Layout

- Base unit: 4px grid — spacing scale of 4, 8, 12, 16, 24, 32, 48, 64.
- Corner radius: generous, consistent with the playful direction — 16px for cards/sheets, 12px for buttons/inputs, full pill radius for chips/badges/tags.
- Touch targets: minimum 44×44pt regardless of the AA-baseline (vs. enhanced) accessibility decision — this is a standard mobile usability floor, not an accessibility upgrade.

### 2.4 Iconography

A single rounded, filled/duotone icon set used consistently throughout (e.g., a Phosphor Icons "Fill" or "Duotone" style, or an equivalent rounded set) — sharp/outline icons will fight the rounded, energetic type and color system. Meal-slot icons (sun for breakfast, etc.) and condition-category icons should be custom-drawn in the same rounded style for visual consistency, since generic icon sets rarely cover "kidney," "liver," etc. well.

### 2.5 Component Library

Key components Claude Code should build as a shared library before wiring up screens:

- **Buttons:** Primary (filled, Sprout Green), Secondary (outline), Tertiary (text-only), Icon button. All with pressed/disabled states.
- **Condition-fit indicator:** a 3-state pill/dot component (Fits / Caution / Conflict) using Fits Green / Caution Amber / a distinct conflict treatment — reused everywhere a recipe or food is evaluated (planner cards, recipe detail, tracker).
- **Nutrient threshold gauge:** a horizontal or radial progress bar per nutrient, showing current intake vs. ceiling/floor, color-shifting through the fit-state palette as it approaches a limit.
- **Macro breakdown chart:** a donut or stacked-bar component showing total calories split into protein / carbs / fat / fiber for a given period, each in a distinct but harmonious color (avoid reusing Alert Red or Trophy Gold here — pick from a small dedicated macro-color set, e.g., muted blue/orange/teal/tan, so it doesn't compete visually with condition-fit or gamification colors elsewhere on the same screen).
- **Nutrient summary panel:** the composite component behind the Tracker's Running Summary (§1.3) — combines a consistency stat, a per-condition within-thresholds rollup, the macro breakdown chart, and a scrollable micronutrient grid (each item using the nutrient threshold gauge above, one per vitamin/mineral). Build this as a single reusable component with configurable time-period (daily/weekly), since both Tracker views use the same panel with different data windows.
- **Recipe card:** image thumbnail, name, condition-fit indicator, favorite/save toggle — used in planner, search, cookbook, and tracker contexts with the same base component.
- **Weekly planner grid:** the 7×4 slot grid itself, as a reusable, scrollable component distinct from any single screen.
- **Badge component:** icon + label, with earned/locked visual states (locked = silhouetted/desaturated, not simply hidden — see §5 on motivational framing).
- **XP/level bar:** progress bar with current level label, used in the Progress tab and as a small persistent header element elsewhere.
- **Streak indicator:** flame or similar icon + count, with a distinct "at risk" visual state (see §3 for the streak-freeze mechanic this ties to).
- **Bottom sheet:** the primary container for recipe suggestions, quick-add logging, and similar in-context flows — used instead of full-screen navigation wherever the task is short.
- **Toast/snackbar:** for badge-earned and level-up celebrations, plus routine confirmations (e.g., "Added to shopping list").
- **Form controls:** multi-select chip group (conditions/symptoms), segmented control (e.g. Day/Week toggle, meal-slot picker), tag input (disliked ingredients).
- **Alert/caution banner:** a visually distinct component (Alert Red, no rounded playful styling, no icon animation) reserved for red-flag symptom routing and condition-conflict warnings — this must look and feel like a different system from the gamification UI, on purpose (see §5).

### 2.6 Motion & Animation

- Celebratory moments (badge unlock, level-up, full-week-planned) use spring-based, bouncy easing (e.g., via `react-native-reanimated`) — this is where the "energetic" personality should show up most.
- All bounce/confetti-style animations must respect the OS-level "Reduce Motion" accessibility setting, falling back to a simple fade/scale transition with no bounce.
- Red-flag alerts and condition-conflict warnings use **no celebratory motion** — appear with a simple, immediate fade-in, reinforcing the tonal split from §2.5's alert banner component.

---

## 3. Gamification System Spec

Per the confirmed "full progression system" direction. Built as Phase 14 of `plans/diet-app-implementation-plan.md` — see that phase for how each mechanic below maps to concrete data/computation (badge criteria phrased here in product terms, made precise there against the app's actual tables).

**Badges (milestone-based, permanent once earned):**
- "First Week Planned" — filled all 28 slots in a week for the first time
- "Full Plate" — 4 full weeks planned (not necessarily consecutive)
- "Logged In" — first tracker entry
- "7-Day Tracker" — 7 consecutive days with at least one tracked meal
- "Cookbook Started" — first recipe favorited
- "Recipe Collector" — 25 recipes favorited
- "Multi-Condition Master" — successfully planned a week with 3+ active conditions with zero unresolved conflicts
- Additional badges per condition category (e.g., "Sodium Savvy" for a week under the sodium ceiling) — expand this list with the contracted RD's input once the condition-rules table is finalized, so badge criteria stay clinically sensible rather than just arbitrary streaks.

**Streaks (time-decaying, require maintenance):**
- **Daily tracking streak** — at least one logged meal per day.
- **Weekly full-plan streak** — a fully planned week, consecutive weeks.
- **Streak-freeze mechanic:** allow a small number of "freezes" (e.g., 1–2 per month) that preserve a streak through a missed day/week — this is a deliberate usability/wellbeing safeguard (see §5) so a single bad day doesn't erase weeks of motivation and turn a health app into a source of guilt.

**Levels/XP:**
- XP awarded for: planning a meal slot (small), completing a full week (medium), logging a tracked meal (small), maintaining a streak milestone (medium), earning a badge (large).
- Levels are cosmetic/motivational only — no gated features behind levels for MVP (avoid the game-design trap of pay-walling core health functionality behind a progression system).

---

## 4. Notification Strategy

**Weekly planning reminder:**
- Fully user-configurable day and time, set during onboarding (no hardcoded default, per stakeholder decision) and editable anytime in Settings.
- Content adapts to state: if the upcoming week has zero planned slots, framed as an invitation ("Ready to plan next week?"); if partially planned, framed as encouragement to finish ("You've planned 3 of 7 days — want to finish the week?").

**Meal check-in prompts:**
- Triggered after a planned meal's typical time window passes (e.g., ~90 minutes after a planned lunch slot's typical time), only for meals that were planned but not yet logged.
- **Batching to prevent fatigue:** don't send one push per meal slot (that's up to 4/day). Default to a single end-of-day digest ("How did lunch and dinner go today?") covering all unlogged planned meals from that day, with the option for a user to opt into more granular per-meal prompts if they want them — default to the less intrusive option.
- Every check-in notification is one-tap dismissible/snoozable, and there's a global mute/reduce-frequency control in notification settings.

---

## 5. Usability Guidance & Content-Design Tensions

These are the judgment calls most likely to go wrong if not handled deliberately — flagging them explicitly rather than leaving them to be discovered late in the build.

**1. Gamification vs. health-related guilt.** A streak-based system in a health-tracking app risks making a missed day feel like a moral failure rather than a normal part of life, which is a genuinely bad outcome for an app dealing with chronic conditions. Mitigations: the streak-freeze mechanic (§3), language that frames a broken streak neutrally ("Your streak reset — every day is a fresh start") rather than punitively, and no public/social comparison (no leaderboards — also consistent with the local-only, no-accounts architecture from the PRD).

**2. Two tonal registers that must never bleed into each other.** The energetic/playful brand voice is right for planning, streaks, and badges — and wrong for a CKD+diabetes sodium conflict warning or a red-flag symptom routing message. The style guide handles this structurally (Alert Red is reserved and never reused for celebration; the alert banner component explicitly has no bounce/confetti motion), but this needs to be enforced as a review checklist item during build: any screen showing a condition conflict or red-flag routing should read as calm and clear, not playful, even though it sits three taps away from a confetti animation.

**3. Onboarding data-entry load.** Conditions + symptoms + food preferences + notification setup is a lot to ask up front. The step-wizard structure with save-and-resume (§1.1) and an explicitly skippable symptoms step are the primary mitigations — don't add further mandatory fields without weighing the drop-off cost.

**4. Contrast verification given the vibrant palette and AA (not enhanced) baseline.** AA is the floor, not a cushion — vibrant palettes fail contrast checks more often than muted ones. Every text-on-color pairing needs an explicit check against the actual rendered values, not just the directional notes in §2.1.

**5. Meal check-in friction.** The one-tap "Yes, I ate this" / "Not quite" pattern (§1.6) exists specifically to keep the most frequent interaction in the app (confirming a planned meal) to a single tap in the common case — resist adding required fields (e.g., portion confirmation) to this path; put anything beyond a yes/no behind the "Not quite" branch instead.

**6. Empty/cold-start states.** A brand-new user has no streak, no badges, an empty cookbook, and an empty planner grid — none of this should read as failure. Locked badges shown as silhouettes (not hidden) give forward motivation; the planner's empty state should lead directly into the "Plan my week" rapid-fire flow rather than a blank grid with no call to action.

**7. Notification fatigue.** Covered functionally in §4, but worth stating as a principle: default to the least intrusive option every time there's a choice (digest over per-meal, user-set cadence over a fixed default), and always provide an easy path to reduce frequency without fully disabling notifications (all-or-nothing controls tend to just get switched off entirely).
