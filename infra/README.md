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
| `DietAppBackend-<env>` | `lib/backend-stack.ts` | **`diet-app-api-handler`** (Node.js 24, 256MB/10s, default 512MB `/tmp`, no VPC): least-privilege execution role (Secrets Manager read scoped to the one secret above, `lambda:InvokeFunction` scoped to the snapshot-reader Lambda below, Bedrock invoke scoped to `anthropic.*` foundation models only, `bedrock:ApplyGuardrail` scoped to the one guardrail above, CloudWatch Logs scoped to its own log group). **`diet-app-usda-snapshot-reader`** (Phase 13, Node.js 24, 1769MB/5min, VPC-attached with an EFS mount, no internet egress): serves USDA snapshot `search`/`detail` lookups from the mounted file and a manually-triggered `sync` operation that refreshes it from S3 — see "USDA snapshot ingestion" below. Shared infra: one minimal VPC (2 isolated subnets, **no NAT Gateway**, an S3 gateway endpoint), one Regional EFS filesystem + access point holding the ingested USDA SQLite snapshot (Branded Foods + Foundation Foods + SR Legacy), one private S3 bucket that's the upload target for a freshly-built snapshot, and one API Gateway REST API: `GET /health` (liveness), `GET /config` (client-configurable notification drip schedule — see "Client-configurable values" below), `GET /usda/search?query=` and `GET /usda/food/{fdcId}` (USDA FoodData Central lookups — served from the EFS snapshot when reachable, live FDC otherwise) — all four requiring IAM auth. |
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

**Live as of 2026-07-23** — `GET /usda/search`/`GET /usda/food/{fdcId}`
are served from the EFS-mounted USDA snapshot (Branded Foods + Foundation
Foods + SR Legacy) via `diet-app-usda-snapshot-reader`, with the live
FoodData Central API as an automatic fallback on any failure. This is
Phase 13's fix for a real production incident: the original design
downloaded the ~1.0GB snapshot from S3 into `/tmp` on every cold start,
which never completed within Lambda's request timeout — confirmed even
at Lambda's 10240MB memory maximum (ruling out compute as the
bottleneck). See `backend/README.md`'s "Phase 13" section for the full
incident writeup and the architecture decision (EFS over DynamoDB,
RDS/Aurora, OpenSearch, S3 HTTP-range-reads, and Provisioned Concurrency).

**The two-Lambda split, and why there's no NAT Gateway:** `apiHandler`
stays exactly as it always has (no VPC, normal internet access) — when it
wants a snapshot lookup it synchronously invokes
`diet-app-usda-snapshot-reader` instead (see `usdaClient.ts`), catching
any failure and falling back to the live API. The reader Lambda is
VPC-attached with an EFS mount but has **no internet egress at all** — it
only ever reads its local EFS mount and (for `sync`, below) talks to S3
through a Gateway VPC Endpoint, which routes VPC traffic to S3 for free
with no NAT Gateway or public IP involved. A NAT Gateway would have cost
~$32-45/month flat regardless of traffic — 10x+ this app's entire
$3/user/month cost ceiling on its own, which is why the split exists
instead of just VPC-attaching the one existing Lambda. Verified via `cdk
diff` before every deploy: `AWS::EC2::NatGateway` should never appear.

**Populating/refreshing the snapshot** — three steps, the first two
unchanged from before Phase 13, the third new:

```bash
# 1. Build the snapshot (run from repo root; downloads ~430MB Branded +
#    ~90MB combined Foundation/SR Legacy from USDA the first time, a
#    couple minutes to ingest — see backend/README.md's script header
#    comment for options, including --branded-only for a faster dev loop)
npm run ingest:usda --workspace backend

# 2. Upload it to S3 — the exact command (with the real bucket name) is
#    printed as a CloudFormation output (`UsdaSnapshotUploadCommand`)
aws s3 cp usda-food-snapshot.sqlite s3://<bucket-from-output>/usda-branded-foods.sqlite

# 3. Sync it from S3 onto the EFS mount the reader Lambda serves from —
#    also printed as a CloudFormation output (`UsdaSnapshotSyncCommand`).
#    This invokes diet-app-usda-snapshot-reader directly (not through API
#    Gateway) with a { "operation": "sync" } payload; it streams the S3
#    object onto EFS and atomically renames it into place, so concurrent
#    search/detail requests never see a half-written file.
aws lambda invoke --function-name diet-app-usda-snapshot-reader \
  --payload '{"operation":"sync"}' --cli-binary-format raw-in-base64-out \
  /tmp/usda-snapshot-sync-result.json && cat /tmp/usda-snapshot-sync-result.json
```

Step 3 typically takes well under a minute for the ~1.0GB file (streamed
over NFS within the VPC, not downloaded over the internet). A Lambda
container that already has the snapshot DB handle open when step 3 runs
keeps serving the *old* file until it's recycled — only new (cold-started
or freshly-recycled) invocations pick up the refreshed data, the same
"next cold start picks it up" behavior this app has always had for
snapshot refreshes.

Re-run all three steps whenever USDA republishes Branded Foods or
Foundation Foods (roughly twice a year, April/October) to refresh the
data — SR Legacy is a frozen/final USDA release and never needs
re-ingesting.

**Verifying it's actually working:** hit `GET /usda/search?query=milk`
against the real deployed API (Cognito-signed request — see
`backend/README.md`'s verification scripts) and confirm a cold request
(first one after a deploy or a while idle) completes in under 5 seconds.
To confirm the live-API fallback still works, temporarily point
`apiHandler`'s `USDA_SNAPSHOT_READER_FUNCTION_NAME` env var at a bogus
function name (or revoke its invoke grant) and re-test — search should
still return results, just from FoodData Central directly.

## Client-configurable values

**`GET /config`** (2026-07-24) — currently serves one value, `dripScheduleDays`
(the app's plan-gap re-engagement notifications' day-offset thresholds,
bundled client-side default `[2, 5, 7, 14]` — see `app/README.md`
"Notifications notes"). Stored as a **plain Lambda environment variable**,
`DRIP_SCHEDULE_DAYS`, on `diet-app-api-handler` — deliberately not a
Secrets Manager secret, since these numbers aren't sensitive (same
pattern as `EXPLAIN_MODEL_ID`/`GUARDRAIL_ID`, both already plain env
vars). Change it without an app rebuild:

```bash
# update-function-configuration replaces the *entire* env var map, so
# re-supply every existing variable, not just the one being changed —
# fetch the current set first if unsure:
aws lambda get-function-configuration \
  --function-name diet-app-api-handler --region us-east-1 \
  --query 'Environment.Variables'

aws lambda update-function-configuration \
  --function-name diet-app-api-handler --region us-east-1 \
  --environment "Variables={API_KEYS_SECRET_ARN=<current-value>,EXPLAIN_MODEL_ID=<current-value>,GUARDRAIL_ID=<current-value>,GUARDRAIL_VERSION=<current-value>,USDA_SNAPSHOT_READER_FUNCTION_NAME=<current-value>,DRIP_SCHEDULE_DAYS='[2,5,10]'}"
```

The client falls back to its bundled default on any failure reaching
this route (network, auth, malformed response) — this app is otherwise
fully offline-tolerant, and a config value this low-stakes doesn't need
a guaranteed-fresh fetch.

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
