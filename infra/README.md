# infra — AWS CDK app

Deploys the AWS backend for the Condition-Aware Nutrition Companion: four
stacks, deliberately small, deliberately least-privilege. See
`../plans/diet-app-architecture.md` §2–§4 for the reasoning behind every
resource here — this file documents *what exists and how to operate it*,
not why.

## Stacks

| Stack | File | Resources |
|---|---|---|
| `DietAppSecrets-<env>` | `lib/secrets-stack.ts` | One Secrets Manager secret, `diet-app/api-keys`, holding third-party API keys (USDA FDC now; Edamam/Spoonacular reserved for Pro tier). Placeholder values only — see "Loading real secrets" below. |
| `DietAppGuardrails-<env>` | `lib/guardrails-stack.ts` | One Bedrock Guardrail (`diet-app-lifestyle-support-guardrail`) with two denied topics: diagnostic/treatment/medication-dosage claims, and symptom-to-condition/nutrient causal claims. Configured in Phase 6, not called from any live prompt until Phase 7. |
| `DietAppBackend-<env>` | `lib/backend-stack.ts` | One Lambda (`diet-app-api-handler`, Node.js 24, 256MB/10s, default 512MB `/tmp`), its least-privilege execution role (Secrets Manager read scoped to the one secret above, S3 read scoped to the one bucket below, Bedrock invoke scoped to `anthropic.*` foundation models only, `bedrock:ApplyGuardrail` scoped to the one guardrail above, CloudWatch Logs scoped to its own log group), one private S3 bucket holding the ingested USDA SQLite snapshot (Branded Foods + Foundation Foods + SR Legacy — see "USDA snapshot ingestion" below), and one API Gateway REST API: `GET /health` (liveness), `GET /usda/search?query=` and `GET /usda/food/{fdcId}` (USDA FoodData Central lookups — served from the snapshot when present, live FDC otherwise) — all three requiring IAM auth. |
| `DietAppCognito-<env>` | `lib/cognito-stack.ts` | One Cognito Identity Pool with **unauthenticated identities only** (no user pool — this is not a login system), and its IAM role scoped to exactly one permission: `execute-api:Invoke` on the backend API above. |

Deploy order is enforced by cross-stack references: Secrets/Guardrails →
Backend → Cognito (Backend needs the secret's ARN and the guardrail's ARN;
Cognito needs the API's ARN). `cdk deploy --all` resolves this
automatically.

Phase 6: the Lambda now has real USDA FoodData Central routes (see
`app/README.md` "Phase 6 notes" for the data-mapping decisions behind
them). Bedrock invocation itself is still a Phase 7 concern — the
Guardrail exists and is independently testable (`aws bedrock-runtime
apply-guardrail`) but nothing calls it from a live prompt yet. Nothing in
this phase persists or processes real user data — the backend still never
sees medical history/symptom/tracker data, only food lookups.

## Prerequisites (owner action — Claude Code cannot do these)

- [ ] AWS account with billing configured
- [ ] Local AWS CLI credentials (IAM user or SSO profile) — `aws sts
      get-caller-identity` should succeed before running any command below
- [ ] AWS Bedrock model access enabled for the target Claude model, in
      **us-east-1** (console → Bedrock → Model access → Request access).
      This is currently a required manual step even with full IAM
      permissions.
- [ ] USDA FoodData Central API key from
      `fdc.nal.usda.gov/api-key-signup` (email-confirmed signup — not
      automatable). Needed for Phase 6, not this phase.
- [ ] An AWS Budgets billing alarm — strongly recommended before deploying,
      since Bedrock/Lambda are usage-based costs with no team to catch a
      runaway bill.

## Commands

Run from the repo root (`npm workspaces` resolves `--workspace infra`), or
`cd infra` and drop the `--workspace infra` flag.

```bash
# Compile-check the CDK app
npm run build --workspace infra

# Run the stack assertion tests (no AWS credentials needed)
npm test --workspace infra

# Render CloudFormation templates locally (no AWS credentials needed —
# this is the fastest way to sanity-check a change)
npm run infra:synth

# One-time per account/region: provisions the CDK bootstrap resources
# (an S3 bucket + IAM roles CDK uses to deploy). Needs real credentials.
npx cdk bootstrap --workspace infra   # or: cd infra && npx cdk bootstrap

# Diff against what's currently deployed
npm run infra:diff

# Deploy all three stacks, in dependency order
npm run infra:deploy

# Tear everything down (does NOT delete the Secrets Manager secret —
# RemovalPolicy.RETAIN is set deliberately so a redeploy never silently
# destroys real API keys)
npm run destroy --workspace infra
```

By default stacks deploy as `DietAppSecrets-dev`, `DietAppBackend-dev`,
`DietAppCognito-dev`. For a prod deploy: `npx cdk deploy --all -c
environment=prod` (drops the `-dev` suffix per `bin/infra.ts`).

## Loading real secrets

CDK only ever writes placeholder values (`"REPLACE_ME"`, `""`). Load the
real USDA key after the secret exists:

```bash
aws secretsmanager put-secret-value \
  --secret-id diet-app/api-keys \
  --secret-string '{"USDA_FDC_API_KEY":"<real key>","EDAMAM_API_KEY":"","SPOONACULAR_API_KEY":""}' \
  --region us-east-1
```

Never commit a real key to source control or put it in CDK code — the
whole point of this stack is that keys live only in Secrets Manager.

## USDA snapshot ingestion

**Deliberately dormant as of 2026-07-23** — `GET /usda/search`/`GET
/usda/food/{fdcId}` are running entirely on the live FoodData Central API
right now, by owner decision. The snapshot path below (Branded Foods +
Foundation Foods + SR Legacy, cached in S3, downloaded to `/tmp` on cold
start) is fully built, but the real ~1.0GB snapshot doesn't
download+open within Lambda's request timeout on a cold start — see
`backend/README.md`'s "Phase 13" section for the full incident and the
chosen fix (EFS + a second, EFS-attached Lambda — scoped in
`plans/diet-app-implementation-plan.md`'s "Phase 13", not yet built).
**Do not re-upload a snapshot to the bucket below without first reading
that section** — the bucket/env vars are deployed but the object is
intentionally kept absent; uploading one will start 502ing cold requests
again until Phase 13 is actually built.

The bucket and env vars (`USDA_SNAPSHOT_S3_BUCKET`/`USDA_SNAPSHOT_S3_KEY`)
are created by this stack unconditionally; the Lambda falls back to the
live API both when they're unset and when the object doesn't exist yet.
For reference, once Phase 13 is built, populating the snapshot looks
like this (the EFS design will add one more step here — syncing the
freshly-built snapshot from S3 onto the EFS filesystem the new
snapshot-reader Lambda mounts — not yet written up since that Lambda
doesn't exist yet):

```bash
# 1. Build the snapshot (run from repo root; downloads ~430MB Branded +
#    ~90MB combined Foundation/SR Legacy from USDA the first time, a
#    couple minutes to ingest — see backend/README.md's script header
#    comment for options, including --branded-only for a faster dev loop)
npm run ingest:usda --workspace backend

# 2. Upload it — the exact command (with the real bucket name) is printed
#    as a CloudFormation output (`UsdaSnapshotUploadCommand`) after deploy
aws s3 cp usda-food-snapshot.sqlite s3://<bucket-from-output>/usda-branded-foods.sqlite
```

The next cold-started Lambda invocation picks it up automatically — no
redeploy needed. Re-run both steps whenever USDA republishes Branded Foods
or Foundation Foods (roughly twice a year, April/October) to refresh the
data — SR Legacy is a frozen/final USDA release and never needs re-ingesting.

## Region

Pinned to **us-east-1** in `bin/infra.ts` (broadest, earliest Bedrock
Claude model availability). Changing it requires re-confirming Bedrock
model access is enabled in the new region — that's a separate manual
console step, not just an env var change.

## What's deliberately not here yet

- Real Bedrock invocation logic — the Guardrail exists (Phase 6) but no
  handler route calls Bedrock yet; that's Phase 7's live prompt.
- A CI pipeline running `synth`/`test` on every PR — noted as an
  engineering standard in the architecture doc, not yet scaffolded.
- The app's default `NutrientDataProvider` is still the Phase 3 mock — the
  real one (Phase 6) exists and is verified but isn't wired in as the
  app's active provider yet; see `app/README.md` "Phase 6 notes".
