/**
 * Settings > Help & FAQ (owner request, 2026-07-24) — plain product copy,
 * not versioned clinical/reference data like condition-rules.json or
 * symptom-nutrient-mapping.json, so this is a plain `.ts` file (same
 * convention as hsaFsaLetterTemplate.ts) rather than a JSON content file.
 *
 * Every factual claim below is grounded in something real elsewhere in
 * this codebase — not marketing copy invented for this screen:
 *   - "Using Convita" describes the actual suggestion-sheet/Plan-my-week/
 *     Tracker/notification flows (design guide §1.2/§1.3/§1.6).
 *   - "Why Convita" describes the actual badge/streak/level mechanics
 *     (engine/gamification.ts's real BADGE_DEFINITIONS and streak-freeze
 *     tolerance) and the real evaluator/micronutrient-grid pipeline.
 *   - "Privacy & data" describes the actual local-only architecture (no
 *     accounts anywhere in the schema), the real USDA sourcing (PRD §"Data
 *     Sources"), and the real LLM-grounding mechanism (engine/
 *     groundingCheck.ts + the backend's Bedrock Guardrail) — not a
 *     generic "we take privacy seriously" claim.
 * Keep this file in sync with the features it describes rather than
 * treating it as fixed copy — if a described flow changes, update the
 * entry in the same change.
 */

export interface FaqEntry {
  id: string;
  question: string;
  answer: string;
}

export interface FaqCategory {
  id: string;
  title: string;
  entries: FaqEntry[];
}

export const FAQ_CATEGORIES: FaqCategory[] = [
  {
    id: 'using',
    title: 'Using Convita',
    entries: [
      {
        id: 'how-suggestions-work',
        question: 'How do meal suggestions work?',
        answer:
          'Tap any empty slot on the Planner and a suggestion sheet opens with recipes already filtered by your active conditions. Each suggestion shows a plain-language "why this fits" note plus a Fits / Caution / Conflict indicator. From there you can accept it, ask for more suggestions, search the full recipe list directly, or pick from your favorited Cookbook recipes.',
      },
      {
        id: 'plan-my-week',
        question: 'What does "Plan my week" do?',
        answer:
          'It fills your whole week in one pass instead of tapping all 28 slots individually — you accept or skip through suggestions rapid-fire until every meal is planned.',
      },
      {
        id: 'logging',
        question: 'How do I log what I actually ate?',
        answer:
          'From the Tracker tab, add an entry manually or log it straight from a recipe you already planned. Logging a planned recipe also marks that slot "Tracked" back on the Planner, so the two stay in sync.',
      },
      {
        id: 'reminders',
        question: 'Can I get reminders to plan or log meals?',
        answer:
          'Yes — set a weekly planning reminder day/time and optional meal check-in prompts under Settings > Notifications. Reminders are capped so you never get more than a couple a day.',
      },
    ],
  },
  {
    id: 'why',
    title: 'Why Convita',
    entries: [
      {
        id: 'gamification',
        question: 'What do badges, streaks, and levels actually do?',
        answer:
          'They’re built to keep you motivated, not to punish you. Badges (like 7-Day Tracker or Recipe Collector) are permanent once earned. Streaks track consistency but tolerate an occasional missed day without resetting to zero. Levels are purely cosmetic — nothing you need is ever gated behind one.',
      },
      {
        id: 'nutrient-analysis',
        question: 'What’s actually in the nutrient analysis?',
        answer:
          'Every recipe, and every day or week you track, is checked against your active conditions’ real thresholds — sodium ceilings, potassium limits, fiber floors, and more — alongside a full vitamins-and-minerals breakdown and a protein/carb/fat/fiber chart. It’s the same underlying math whether you’re looking at one recipe or your whole week.',
      },
      {
        id: 'multi-condition',
        question: 'Does the app understand my specific conditions?',
        answer:
          'Yes — you can track up to 5 conditions at once from a library spanning cardiometabolic, weight, renal/hepatic, and mental-health/neurodevelopmental categories. Every result is evaluated per condition, not averaged together, so a food that works for one and conflicts with another shows both, clearly.',
      },
    ],
  },
  {
    id: 'privacy',
    title: 'Privacy & data',
    entries: [
      {
        id: 'no-account',
        question: 'Do I need to create an account?',
        answer:
          'No. There’s no sign-up, no email, and no login — Convita is built to work entirely without one.',
      },
      {
        id: 'where-stored',
        question: 'Where is my health data stored?',
        answer:
          'On your device, in a local database — never in the cloud. Your conditions, symptoms, food preferences, and tracking history never leave your phone, except as the minimal, de-identified facts needed for a specific AI explanation, and even that never includes your name or any account ID, because the app never collects one.',
      },
      {
        id: 'data-source',
        question: 'Where do the nutrition numbers come from?',
        answer:
          'USDA FoodData Central, the federal government’s own nutrient database, with recipes sourced from USDA-affiliated programs (MyPlate Kitchen, Nutrition.gov, SNAP-Ed) — not a proprietary or crowdsourced dataset.',
      },
      {
        id: 'ai-trust',
        question: 'Can I trust the AI-written explanations?',
        answer:
          'The app’s AI never invents a number or calculates anything itself — it only narrates results a deterministic engine already computed from your real data, and it’s technically blocked from making diagnostic or treatment claims. Any number you see in an explanation traces back to your own tracked data, not a guess.',
      },
      {
        id: 'not-medical-advice',
        question: 'Is this app a substitute for my doctor?',
        answer:
          'No. Convita is a lifestyle support tool, not a diagnosis or treatment tool. It helps you plan and track meals against your own conditions and goals, but it never replaces the personalized advice of a healthcare provider.',
      },
    ],
  },
];
