# Condition-Aware Nutrition Companion

A React Native mobile app — planner, tracker, and LLM interface for
condition-aware nutrition — built solo, local-only (no accounts, no
server-side health data storage). Full context lives in `/plans`:

- `plans/diet-app-implementation-plan.md` — phase-by-phase build plan (source of truth for sequencing)
- `plans/diet-app-architecture.md` — technical architecture and stack decisions
- `plans/diet-app-design-guide.md` — UX flows, visual style, gamification spec

## Status

**Phase 0 (AWS & Project Infrastructure Setup): code complete, not yet
deployed.** See `infra/README.md` for what's built and the manual
prerequisites still outstanding on the owner's side (AWS credentials,
Bedrock model access, USDA FDC key, billing alarm) — none of that can be
automated from this environment.

## Repo layout

```
/app        # React Native client (Phase 1+)
/backend    # Lambda source — thin USDA/Bedrock proxy, no business logic (Phase 6+)
/infra      # AWS CDK app (TypeScript) — Secrets Manager, Lambda + API Gateway, Cognito
/plans      # PRD, implementation plan, design guide, architecture doc
```

`/app` doesn't exist yet — it's created in Phase 1.

## Tooling

- **Package manager:** npm workspaces (`backend`, `infra`; `app` joins in Phase 1)
- **Language:** TypeScript strict mode everywhere — client, backend, infra
- **IaC:** AWS CDK (TypeScript), region `us-east-1`

## Getting started

```bash
npm install                    # installs all workspaces
npm run infra:synth            # renders CloudFormation locally, no AWS credentials needed
```

Deploying requires AWS credentials — see `infra/README.md` for the full
prerequisite checklist and deploy commands.
