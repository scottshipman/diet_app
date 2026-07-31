#!/usr/bin/env node
import * as cdk from "aws-cdk-lib/core";
import { SecretsStack } from "../lib/secrets-stack";
import { BackendStack } from "../lib/backend-stack";
import { CognitoStack } from "../lib/cognito-stack";
import { GuardrailsStack } from "../lib/guardrails-stack";

const app = new cdk.App();

// Region is pinned deliberately (broadest/earliest Bedrock Claude model
// availability); account resolves from whatever AWS credentials/profile is
// active when you run `cdk synth`/`cdk deploy` — see infra/README.md.
const env = {
  account: process.env.CDK_DEFAULT_ACCOUNT,
  region: "us-east-1",
};

const environmentName = app.node.tryGetContext("environment") ?? "dev";
const stackSuffix = environmentName === "prod" ? "" : `-${environmentName}`;

// Guard against ever repeating the 2026-07-31 incident: a prod deploy went
// out to whatever AWS account the active credentials happened to resolve to
// (966985307693) instead of the intended 503018649996, because nothing
// checked. Fails fast, before synth creates anything, if that happens
// again. Both dev and prod belong in the same account, so this applies to
// every environment, not just prod.
const EXPECTED_ACCOUNT = "503018649996";
if (env.account && env.account !== EXPECTED_ACCOUNT) {
  throw new Error(
    `Refusing to deploy environment=${environmentName}: active AWS credentials resolve to account ${env.account}, ` +
      `but this app must only ever deploy to ${EXPECTED_ACCOUNT}. Check your AWS profile (aws sts get-caller-identity).`,
  );
}

// Separate from stackSuffix: dev's physical resource names (Secrets Manager
// secret name, Lambda function names, Bedrock guardrail name) were never
// environment-scoped and are already deployed unsuffixed — changing that now
// would replace live dev resources for no reason. Only prod gets an explicit
// physical-name suffix, so it can't collide with dev's existing names.
const physicalNameSuffix = environmentName === "prod" ? "-prod" : "";

// Email address for CloudWatch alarm notifications (caught exceptions,
// Lambda platform errors, API Gateway 5xx). Override per-deploy with
// `-c alertEmail=<address>` if needed.
const alertEmail = app.node.tryGetContext("alertEmail") ?? "k.scott.shipman@gmail.com";

const secrets = new SecretsStack(app, `DietAppSecrets${stackSuffix}`, {
  env,
  description: "Secrets Manager: third-party API keys for the diet-app backend proxy.",
  physicalNameSuffix,
});

const guardrails = new GuardrailsStack(app, `DietAppGuardrails${stackSuffix}`, {
  env,
  description: "Bedrock Guardrails: blocks diagnostic/treatment and symptom-causal claims.",
  physicalNameSuffix,
});

const backend = new BackendStack(app, `DietAppBackend${stackSuffix}`, {
  env,
  description: "Lambda + API Gateway: thin proxy to USDA FoodData Central and Bedrock.",
  apiKeysSecret: secrets.apiKeysSecret,
  guardrail: guardrails.guardrail,
  physicalNameSuffix,
  alertEmail,
});

new CognitoStack(app, `DietAppCognito${stackSuffix}`, {
  env,
  description: "Unauthenticated Cognito Identity Pool for scoped, temporary client credentials.",
  api: backend.api,
});
