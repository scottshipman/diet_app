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
| `DietAppBackend-<env>` | `lib/backend-stack.ts` | One Lambda (`diet-app-api-handler`, Node.js 20), its least-privilege execution role (Secrets Manager read scoped to the one secret above, Bedrock invoke scoped to `anthropic.*` foundation models only, `bedrock:ApplyGuardrail` scoped to the one guardrail above, CloudWatch Logs scoped to its own log group), and one API Gateway REST API: `GET /health` (liveness), `GET /usda/search?query=` and `GET /usda/food/{fdcId}` (real USDA FoodData Central lookups, Phase 6) — all three requiring IAM auth. |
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
