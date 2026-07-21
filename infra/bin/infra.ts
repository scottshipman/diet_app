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

const secrets = new SecretsStack(app, `DietAppSecrets${stackSuffix}`, {
  env,
  description: "Secrets Manager: third-party API keys for the diet-app backend proxy.",
});

const guardrails = new GuardrailsStack(app, `DietAppGuardrails${stackSuffix}`, {
  env,
  description: "Bedrock Guardrails: blocks diagnostic/treatment and symptom-causal claims.",
});

const backend = new BackendStack(app, `DietAppBackend${stackSuffix}`, {
  env,
  description: "Lambda + API Gateway: thin proxy to USDA FoodData Central and Bedrock.",
  apiKeysSecret: secrets.apiKeysSecret,
  guardrail: guardrails.guardrail,
});

new CognitoStack(app, `DietAppCognito${stackSuffix}`, {
  env,
  description: "Unauthenticated Cognito Identity Pool for scoped, temporary client credentials.",
  api: backend.api,
});
