import * as cdk from "aws-cdk-lib/core";
import { Template, Match } from "aws-cdk-lib/assertions";
import { SecretsStack } from "../lib/secrets-stack";
import { BackendStack } from "../lib/backend-stack";
import { CognitoStack } from "../lib/cognito-stack";
import { GuardrailsStack } from "../lib/guardrails-stack";

function buildCognitoTemplate() {
  const app = new cdk.App();
  const env = { region: "us-east-1" };
  const secrets = new SecretsStack(app, "TestSecretsStack", { env, physicalNameSuffix: "" });
  const guardrails = new GuardrailsStack(app, "TestGuardrailsStack", { env, physicalNameSuffix: "" });
  const backend = new BackendStack(app, "TestBackendStack", {
    env,
    apiKeysSecret: secrets.apiKeysSecret,
    guardrail: guardrails.guardrail,
    physicalNameSuffix: "",
    alertEmail: "test@example.com",
  });
  const cognito = new CognitoStack(app, "TestCognitoStack", {
    env,
    api: backend.api,
  });
  return Template.fromStack(cognito);
}

test("identity pool allows only unauthenticated identities", () => {
  const template = buildCognitoTemplate();

  template.hasResourceProperties("AWS::Cognito::IdentityPool", {
    AllowUnauthenticatedIdentities: true,
  });
});

test("unauthenticated role is scoped to execute-api:Invoke only", () => {
  const template = buildCognitoTemplate();

  template.hasResourceProperties("AWS::IAM::Policy", {
    PolicyDocument: {
      Statement: Match.arrayWith([
        Match.objectLike({
          Sid: "InvokeDietAppApiOnly",
          Action: "execute-api:Invoke",
        }),
      ]),
    },
  });
});

test("identity pool has exactly one role attachment", () => {
  const template = buildCognitoTemplate();

  template.resourceCountIs("AWS::Cognito::IdentityPoolRoleAttachment", 1);
});
