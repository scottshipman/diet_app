# app — React Native client

Expo (managed, TypeScript) client for the Condition-Aware Nutrition Companion.
Phase 1 scope: navigation shell + WatermelonDB local schema, no business logic
yet. See `../plans/diet-app-implementation-plan.md` for what's deferred to
later phases.

## What's here

- **Navigation** (`src/navigation/`) — follows the design guide's §1.5 5-tab
  bottom-bar IA, confirmed by the owner:
  - `RootNavigator.tsx` (native-stack): `Onboarding` -> `Main` -> `RecipeDetail`.
    `RecipeDetail` is root-level (not inside a tab) so it overlays the tab bar
    when pushed from Planner or Cookbook.
  - `MainTabs.tsx` (bottom-tabs, `Main`'s component): Planner (default tab),
    Tracker, Cookbook, Progress, Settings.
  - `SettingsStack.tsx` (native-stack, nested inside the Settings tab):
    SettingsHome -> Conditions / Symptoms. Per the design guide, these reuse
    the same screens the (not-yet-built) onboarding wizard will use — not a
    second edit UI.
  - `types.ts` is the single source of truth for all three navigators'
    param lists and composite screen-prop types (`RootStackScreenProps`,
    `MainTabScreenProps`, `SettingsStackScreenProps`), following React
    Navigation's documented nested-navigator TypeScript pattern.
- **WatermelonDB schema** (`src/data/schema.ts`) — all 7 tables from the
  architectural decisions: `conditions`, `symptoms`, `user_conditions`,
  `user_symptoms`, `food_log`, `recipes_cache`, `nutrient_cache`. See "Schema
  notes" below — column-level shape isn't specified anywhere in `/plans` (no
  PRD file exists in this repo, only the architecture doc, design guide, and
  implementation plan), so this is engineering judgment, not a transcription
  of a spec.
- **Providers/engine/content directories** (`src/providers`, `src/engine`,
  `src/content`) — created empty, matching the architecture doc's project
  structure (§4). Populated starting Phase 2/3.

## Schema notes

- `conditions` / `symptoms` are local catalog mirrors of the bundled
  condition-rules / symptom-nutrient JSON (Phase 2 content, not yet written).
  `user_conditions` / `user_symptoms` are the user's actual selections —
  kept as separate tables so the catalog can be re-synced from a content
  update without touching user data.
- `user_conditions.priority` exists to support the "cap of 5, deprioritize
  one" flow from Phase 2's acceptance criteria.
- `food_log.nutrient_snapshot_json` freezes the nutrient profile at log
  time, deliberately, so a later USDA data refresh can't retroactively
  change a day's historical totals.
- `recipes_cache` / `nutrient_cache` store their payload as a `data_json`
  blob rather than individual columns — the real `RecipeProvider` /
  `NutrientDataProvider` shapes aren't finalized until Phase 4/6, and a
  blob avoids a second migration once they are.
- Schema is version 1, no migrations yet. Add a migration
  (`src/data/migrations.ts`) instead of editing table shapes in place once
  any of this ships to a real device.

## Testing

Two Jest projects (`jest.config.js`):

- **`data`** — plain Node environment, no RN Haste platform resolution.
  Covers `src/data` and `src/engine`. This matters: WatermelonDB's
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
  - You'll see a benign `act(...)` console warning during these tests,
    coming from `@react-navigation/core`'s internal `PreventRemoveProvider`
    state updates. This is an upstream React Navigation + React 19 testing
    timing quirk, not a bug in this app's code — tests pass regardless.

```bash
npm test          # both projects
npm run typecheck # tsc --noEmit
```

## Known local-environment gaps

Both are environment problems on the current dev machine, not code
problems — the app code itself is expected to work once either is fixed.

- **Android**: no Android SDK/emulator installed on this machine
  (`ANDROID_HOME`/`adb` not found). Not attempted this phase; verify on
  Android once the SDK exists.
- **iOS device/simulator build**: `npx expo prebuild` runs, but `pod
  install` fails — this Mac runs macOS 12.7.6 (Monterey) with Xcode 14.2,
  and Xcode 14+ stripped the Ruby.framework headers that system Ruby
  (`/usr/bin/ruby`, 2.6.10) needs to build native gem extensions, so the
  system CocoaPods gem (1.10.0, too old for current podspecs) can't be
  upgraded in place. Homebrew's `cocoapods` formula doesn't ship a bottle
  for an OS this old, so `brew install cocoapods` wants to compile LLVM
  from source (45+ min) — not worth it given the machine is being retired.
  **The owner is moving to a newer Mac after this phase** — pick this back
  up there: `xcode-select -p` / `pod --version` should already work
  cleanly on a current macOS + Xcode + CocoaPods combo, no rbenv/Ruby
  surgery needed. If it doesn't, `rbenv install` a modern Ruby is the
  standard fix (see the CocoaPods-fix discussion in this phase's session
  for the diagnosis).
  - Steps once on the new machine: `cd app && npx expo prebuild --platform
    ios && npx expo run:ios` (this also regenerates a fresh `/ios` — it's
    gitignored, never commit it).
  - The typecheck + Jest suites above are not a substitute for this — they
    don't prove the native module (WatermelonDB via
    `@morrowdigital/watermelondb-expo-plugin`) actually links and runs on
    a real iOS build. Treat that as still-unverified until the simulator
    build succeeds.

## AWS

None. Phase 1 has zero AWS dependency — it's a local-only client + local
SQLite schema. Nothing to spin up or down for this phase; the Phase 0
stacks (`DietAppSecrets-dev`, `DietAppBackend-dev`, `DietAppCognito-dev`)
are unaffected by anything in this phase and can stay however they were
left.

## Running

```bash
npm start          # Metro bundler — Expo Go will NOT work (WatermelonDB is a
                    # native module), you need a custom dev client
npm run prebuild    # generates native ios/ (and android/, once that SDK exists)
npm run ios         # expo run:ios — builds + launches the dev client on the
                    # iOS simulator (blocked on this machine, see above)
```
