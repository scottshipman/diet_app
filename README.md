# Condition-Aware Nutrition Companion

A React Native mobile app — planner, tracker, and LLM interface for
condition-aware nutrition — built solo, local-only (no accounts, no
server-side health data storage). Full context lives in `/plans`:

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
verified via Jest (schema round-trip + full navigation render/traversal),
not yet verified on a real iOS/Android build.** See `app/README.md` —
"Known local-environment gaps" for why (no Android SDK on this machine;
iOS blocked on a CocoaPods/Ruby toolchain issue tied to this Mac's macOS
version, to be resolved on the newer Mac the owner is moving to next).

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
