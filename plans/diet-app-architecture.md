# Architecture: Condition-Aware Nutrition Companion

> Synthesizes `diet-app-prd.md`, `diet-app-implementation-plan.md`, and `diet-app-design-guide.md` into a single technical reference. Intended as standing context for Claude Code during the build — read this alongside those three files, not instead of them.

---

## 1. Executive Summary

A React Native mobile app, built and maintained solo, that stores a user's medical history (diagnosed conditions + self-reported symptoms), food preferences, and eating history entirely on-device, runs a deterministic multi-condition nutrient-threshold engine locally, and uses AWS Bedrock to explain results, suggest meals, and narrate tracking — never to originate a medical claim or numeric threshold itself. No user accounts, no cloud sync, no server-side health data storage at MVP.

---

## 2. Architecture Proposal

**Style:** a thin client-heavy architecture, not a traditional client/server app. Almost all state and logic lives on-device; the backend exists solely to keep secrets and Bedrock calls out of the mobile client, not to run business logic.

**Domain separation (client):** Onboarding/Medical History, Planner, Tracker, Recipes/Cookbook, Gamification, Settings — each a self-contained module. The deterministic nutrient engine and the condition-rules/symptom-nutrient content are a separate, lower layer these domains all depend on, not owned by any one screen.

**Layering (client):**
1. **Presentation** — RN screens/components, styled per the design guide
2. **Domain logic** — deterministic evaluator (ceilings/floors/pattern rules), gamification rules (XP/streaks/badges), notification scheduling logic
3. **Data** — WatermelonDB models and DAOs
4. **Providers** — `NutrientDataProvider`, `RecipeProvider`, `ExplanationProvider` interfaces, each with a mock/seed implementation and a real (backend-calling) implementation behind the same contract

**Service communication:** the client talks to exactly one backend, for exactly two purposes — real-time USDA FoodData Central lookups (cached client-side afterward) and Bedrock invocations. Every other read/write is local. There is no event bus, message queue, or pub/sub layer — unnecessary at this scale and would be pure overengineering for a single-device, no-accounts app.

**Security:** Secrets Manager holds all third-party keys; Cognito unauthenticated identity pool scopes temporary credentials for the client-to-backend call; no PII/health data ever reaches backend logs; on-device encryption at rest for WatermelonDB. No HIPAA obligations by design (no covered-entity/business-associate relationship) — this changes immediately if any future feature adds a provider/insurer/EHR integration.

**Observability:** minimal CloudWatch logging on the Lambda (structured, PII/health-data fields excluded), plus Bedrock token-usage/cost and latency tracked explicitly since that's the main variable operating cost for a solo owner. **Client-side crash reporting: confirmed, via Sentry** (or an equivalent RN-native crash tool) — configured specifically to capture crash/stack-trace/device diagnostic data only, never medical history, symptom, or tracker content. Concretely: `sendDefaultPii: false`, breadcrumb capture disabled for any screen/component that renders or handles condition, symptom, or free-text medical fields, and no session-replay/screenshot capture (several crash tools offer this as a feature — explicitly leave it off given what's on-screen in this app). Treat this as a real configuration task, not a default install — the risk isn't that crash reporting is inherently unsafe, it's that default SDK behavior tends to capture more than you want by default (console logs, network bodies, input values), and this app's screens are unusually dense with exactly the data that shouldn't leak into a third-party crash dashboard.

**Deployment model:** mobile app store releases (iOS/Android) + a serverless AWS backend deployed via IaC. No servers to patch, no containers to orchestrate.

---

## 3. Recommended Stack

| Layer | Choice | Rationale |
|---|---|---|
| Client framework | React Native | Confirmed this session |
| Client tooling | **Expo (confirmed)** | Managed builds, OTA updates, `expo-notifications` for local scheduling, simpler solo-maintenance story than bare RN CLI's native project files. Does not negatively affect notification reliability or testing — `expo-notifications` fully supports the background/killed scheduling behavior described in §2. **One testing caveat:** validate notification behavior on an EAS **development build**, not the Expo Go sandbox client — Expo Go doesn't fully replicate backgrounded/killed-app notification delivery, so testing there would give a false read on this feature specifically. |
| Navigation | React Navigation | Standard, well-supported |
| Local DB | WatermelonDB (SQLite) | Per PRD |
| Client state | React Context + hooks | App-scale doesn't justify Redux/MobX — avoid the overengineering trap here |
| Backend compute | AWS Lambda (Node.js/TypeScript) | Thin proxy only; no framework needed (avoid Express-in-Lambda overhead) |
| API layer | API Gateway (REST) | Pairs naturally with Lambda + Cognito authorizer |
| IaC | AWS CDK (TypeScript) | **Confirmed** — same language as the Lambda code, one less context switch for a solo owner |
| LLM | AWS Bedrock (Claude) + Guardrails | Per PRD |
| Identity | Cognito Identity Pool (unauthenticated) | Scoped temp credentials without building a login system |
| Secrets | AWS Secrets Manager | Per PRD |

### Key decision surfaced during architecture review: push notifications must be local-only

The PRD describes two notification types (weekly planning reminder, meal check-in prompts) without fully resolving *how* they're delivered. Because there are no user accounts and no device-token registry on the backend, there's no mechanism for the server to push a notification to a specific user's device on a schedule — that pattern requires a persistent server-side identity to target, which conflicts with the local-only architecture.

**Resolution:** both notification types should be implemented as **on-device scheduled local notifications** (`expo-notifications` scheduling API), computed and re-scheduled entirely client-side based on the user's planner/tracker data already on the device. No SNS, no push tokens, no backend involvement.

**Verified — this genuinely produces real OS-level notifications, not just in-app banners.** A scheduled local notification (time-interval or calendar-date trigger) is delivered by the OS itself — it appears in the notification tray/lock screen even if the app is backgrounded or fully force-quit, the same mechanism an alarm clock or calendar app uses. The user does not need to have the app open. Confirmed details and caveats to build against:

- **Foreground behavior differs from background/killed:** by default, iOS shows no alert if a scheduled notification fires while the app is in the foreground — `Notifications.setNotificationHandler` must be configured explicitly to control (or force) foreground presentation. Don't assume the default handles this.
- **Android requires a notification channel** to be configured (`setNotificationChannelAsync`) or notifications can silently fail to appear — an easy-to-miss setup step, not automatic.
- **Android battery-optimization/Doze settings** on some devices (and more aggressively on some OEM Android skins) can suppress scheduled notification delivery if the app isn't exempted — worth surfacing to the user in-app (e.g., a one-time prompt suggesting they disable battery optimization for the app) rather than silently accepting missed reminders.
- **The real constraint, and the one to design around carefully:** a scheduled notification's content is fixed at scheduling time — there's no live process to recompute it when it actually fires, since the app may not be running. This means the app must **actively cancel and reschedule pending notifications whenever the underlying state changes**, not just schedule once and forget. Concretely: if a "did you eat lunch?" notification is scheduled for 2pm and the user logs lunch at 1pm, the app needs to cancel that pending notification at logging time — otherwise it fires anyway, referencing a meal the user already confirmed. This reconciliation logic (schedule on plan/edit, cancel on log/delete) is a specific piece of work to build, not a side effect of the scheduling API.
- Combined with the iOS 64-pending-notification cap (§6), this pushes toward the digest-based default from the design guide (one end-of-day check-in notification, not one per meal slot) being the safer default implementation, not just the friendlier one.
- **Test on real devices** — simulators and Expo Go don't fully replicate backgrounded/killed notification behavior.
- **Reconciliation timing: resolved — cancel/reschedule immediately on the relevant action** (log a meal → cancel its pending notification right away; edit a planned meal → reschedule accordingly), rather than a periodic sweep. This minimizes the window where a stale notification could fire referencing an already-resolved meal.
- **Fault-tolerance addendum:** immediate-only reconciliation has one gap worth designing around — if a cancel call fails silently (app killed mid-write, a notification API error that isn't surfaced), nothing corrects it until the next relevant action touches that same notification. Recommend pairing the immediate approach with a lightweight periodic reconciliation sweep on app open (diff pending scheduled notifications against current planner/tracker state, cancel anything stale) as a low-cost safety net — this doesn't change the primary mechanism, it just catches the rare case where the immediate path didn't complete.

---

## 4. Project Structure

```
/app                          # React Native client
  /src
    /domains
      /onboarding              # conditions + symptoms + preferences capture
      /planner                 # weekly grid, recipe suggestion sheet
      /tracker                 # logging, running summary panel
      /recipes                 # browse/search/detail, cookbook
      /gamification            # badges, streaks, XP
      /settings
    /engine                    # deterministic evaluator (ceilings/floors/patterns)
    /providers                 # NutrientDataProvider, RecipeProvider, ExplanationProvider
      /mock
      /real
    /data                      # WatermelonDB schema + models
    /content                   # bundled versioned JSON: condition-rules, symptom-nutrient-map
/backend                       # Lambda source
  /src
    /handlers
    /services                  # usdaClient, bedrockClient
/infra                         # AWS CDK app
  /lib                         # secrets-stack, cognito-stack, backend-stack
/plans                         # PRD, implementation plan, design guide, this file
```

---

## 5. Engineering Standards

- **TypeScript strict mode** across client, backend, and infra — no exceptions, given how much of this system's safety rests on interfaces (`NutrientDataProvider` etc.) being honored exactly.
- **ESLint + Prettier**, one shared config across `/app` and `/backend`.
- **Testing:** Jest for unit tests everywhere; the deterministic engine (`/src/engine`) needs the highest coverage in the codebase — it's the safety-critical core per the PRD's "LLM explains, never calculates" principle. React Native Testing Library for component tests.
- **Git workflow:** trunk-based, short-lived feature branches. No need for a heavier gitflow model as a solo owner.
- **CI:** a single GitHub Actions workflow running lint + typecheck + test on every PR. Keep it boring.
- **Environments:** dev/staging/prod via Expo/EAS build profiles and separate CDK stack deployments. Secrets never in `.env` files committed to source control — only in Secrets Manager, read by Lambda at runtime.
- **Contract tests for providers:** since the mock and real implementations of `NutrientDataProvider`/`RecipeProvider`/`ExplanationProvider` must be interchangeable, write a shared test suite that runs against both implementations to catch drift early — this is the main safeguard against a mock-to-real swap silently breaking behavior.
- **Crash reporting data-scrubbing checklist:** before Sentry (or equivalent) goes live, explicitly verify — PII capture disabled, breadcrumb/console capture disabled on medical-history/symptom/tracker screens, no screenshot or session-replay capture enabled, and a manual test confirming a crash triggered from within a filled-out symptom form produces a report containing only stack trace/device info. Treat this checklist as a release gate for the crash-reporting integration specifically, not a one-time setup note.

---

## 6. Technical Risks

| Risk | Notes |
|---|---|
| iOS caps local notifications at 64 pending per app | Directly constrains the "granular per-meal check-in" opt-in from the design guide — if a user opts into per-meal prompts across several weeks planned in advance, scheduling logic needs to rotate/cap scheduled notifications rather than assume unlimited scheduling. Worth a specific test case. |
| Mock-to-real provider swap regressions | Mitigated by contract tests (§5); still the highest-risk seam in the codebase since it's where "stubbed for MVP" becomes "real and load-bearing." |
| Bedrock/USDA cost and latency variability | Track explicitly from day one (§2 observability); this is the primary operating-cost risk for a solo owner, not infrastructure capacity. |
| Local-only data loss (no cloud backup in v1) | Per PRD — mitigate with local export/backup-to-file (Phase 10). |
| Solo-owner bus factor | Keep the backend as close to zero-maintenance as possible; avoid any feature that would require on-call coverage. |

(Regulatory, evidence-strength, and content-licensing risks are already covered in the PRD's risk table — not duplicated here.)

---

## 7. Scalability Analysis

This architecture is deliberately low-scale-risk: because there are no accounts and no server-side user data, "scale" here means backend *request volume* (Bedrock/USDA calls), not data growth. Lambda and API Gateway scale automatically; the real constraint is cost per active user (Bedrock tokens), not infrastructure capacity. This is appropriate for a solo-owner MVP — don't add capacity planning work this system doesn't need yet.

The one real scalability inflection point is the v2.0 cross-device sync idea from the PRD roadmap: adding accounts and server-side data storage is a genuine architecture change (likely DynamoDB, likely a real auth system), not an incremental extension of this one, and would reintroduce HIPAA/state-health-data-law exposure at a materially higher severity than today's local-only design. Treat that as a distinct architecture decision when the time comes, not a natural next phase of this one.

---

## 8. DevOps & Infrastructure

- CDK stacks per environment (dev/prod), deployed via `cdk deploy`, per the implementation plan's Phase 0/6.
- A manual approval step before prod deploys is sufficient — no need for a release-train process at this scale.
- CloudWatch dashboard tracking: Lambda error rate/latency, Bedrock token usage and cost, USDA FDC call volume against the 1,000/hr rate limit.
- AWS Budgets alarm (per PRD Phase 0) — the single most important guardrail for a solo owner against a runaway bill.
- EAS Build/Submit for app store release automation.

---

## 9. AI-Readiness Strategy

The "LLM explains, never calculates" pattern *is* this system's AI-readiness strategy — it means the LLM layer is swappable (a different model, a different provider, even a non-Bedrock LLM later) without touching the deterministic core, because the `ExplanationProvider` interface is the only seam the rest of the app touches. Bedrock Guardrails configuration should be version-controlled in the CDK stack, not managed by hand in the console, so it evolves alongside the app rather than drifting from it.

**Future consideration, not MVP scope:** if the recipe corpus grows large enough that deterministic filtering plus an LLM-narrated shortlist stops feeling sufficient, Bedrock Knowledge Bases (semantic search over the recipe corpus) is the natural next step — but the 10–20 recipe MVP seed set and even the Pro-tier commercial API scale don't need this yet.

---

## 10. Recommended MVP Scope

See `diet-app-implementation-plan.md`, Phases 0–10, for the full breakdown. In short: infrastructure setup → app scaffold/schema → medical history onboarding → deterministic nutrient engine → recipe corpus/fit UI → tracker → backend proxy → LLM explanations → conversational suggestions → symptom correlation → settings/export. Not re-derived here to avoid the two documents drifting out of sync — treat the implementation plan as the source of truth for phase sequencing.

---

## 11. Technical Roadmap

- **MVP:** as above, free-only data sources, local-only, no accounts.
- **v1.1:** Pro-tier commercial recipe API, expanded condition library, RD-telehealth referral links.
- **v2.0:** cross-device sync — treated as a genuine architecture reassessment (§7), not an incremental phase.

---

## 12. Open Questions / Ambiguities

None remaining — Expo, CDK, crash reporting, and notification reconciliation timing (§3) are all confirmed decisions. This section is kept as a placeholder in case new ambiguities surface once Claude Code begins implementation; add to it rather than deciding silently if something genuinely unresolved comes up mid-build.
