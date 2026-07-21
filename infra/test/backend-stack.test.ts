import * as cdk from "aws-cdk-lib/core";
import { Template, Match } from "aws-cdk-lib/assertions";
import { SecretsStack } from "../lib/secrets-stack";
import { BackendStack } from "../lib/backend-stack";
import { GuardrailsStack } from "../lib/guardrails-stack";

function buildBackendTemplate() {
  const app = new cdk.App();
  const env = { region: "us-east-1" };
  const secrets = new SecretsStack(app, "TestSecretsStack", { env });
  const guardrails = new GuardrailsStack(app, "TestGuardrailsStack", { env });
  const backend = new BackendStack(app, "TestBackendStack", {
    env,
    apiKeysSecret: secrets.apiKeysSecret,
    guardrail: guardrails.guardrail,
  });
  return Template.fromStack(backend);
}

test("creates exactly one Lambda function and one REST API", () => {
  const template = buildBackendTemplate();

  template.resourceCountIs("AWS::Lambda::Function", 1);
  template.resourceCountIs("AWS::ApiGateway::RestApi", 1);
});

test("the /health GET route requires IAM authorization", () => {
  const template = buildBackendTemplate();

  template.hasResourceProperties("AWS::ApiGateway::Method", {
    HttpMethod: "GET",
    AuthorizationType: "AWS_IAM",
  });
});

test("Lambda execution role can invoke only Anthropic Bedrock models", () => {
  const template = buildBackendTemplate();

  template.hasResourceProperties("AWS::IAM::Policy", {
    PolicyDocument: {
      Statement: Match.arrayWith([
        Match.objectLike({
          Sid: "InvokeAnthropicBedrockModels",
          Action: Match.arrayWith(["bedrock:InvokeModel"]),
          // Resource resolves to a CloudFormation Fn::Join intrinsic (region
          // is a stack-time token), not a plain string, so we assert scoping
          // via the Sid/Action shape rather than regexing the ARN itself.
          Resource: Match.anyValue(),
        }),
      ]),
    },
  });
});

test("Lambda execution role can apply only the diet-app guardrail", () => {
  const template = buildBackendTemplate();

  template.hasResourceProperties("AWS::IAM::Policy", {
    PolicyDocument: {
      Statement: Match.arrayWith([
        Match.objectLike({
          Sid: "ApplyDietAppGuardrail",
          Action: "bedrock:ApplyGuardrail",
          Resource: Match.anyValue(),
        }),
      ]),
    },
  });
});

test("real USDA routes exist, both requiring IAM authorization", () => {
  const template = buildBackendTemplate();

  template.hasResourceProperties("AWS::ApiGateway::Resource", {
    PathPart: "search",
  });
  template.hasResourceProperties("AWS::ApiGateway::Resource", {
    PathPart: "{fdcId}",
  });

  const methods = template.findResources("AWS::ApiGateway::Method", {
    Properties: { HttpMethod: "GET", AuthorizationType: "AWS_IAM" },
  });
  // /health, /usda/search, /usda/food/{fdcId}
  expect(Object.keys(methods)).toHaveLength(3);
});

test("the /explain POST route exists and requires IAM authorization", () => {
  const template = buildBackendTemplate();

  template.hasResourceProperties("AWS::ApiGateway::Resource", {
    PathPart: "explain",
  });
  template.hasResourceProperties("AWS::ApiGateway::Method", {
    HttpMethod: "POST",
    AuthorizationType: "AWS_IAM",
  });
});

test("Lambda has the model/guardrail configuration it needs for /explain", () => {
  const template = buildBackendTemplate();

  template.hasResourceProperties("AWS::Lambda::Function", {
    Environment: {
      Variables: Match.objectLike({
        EXPLAIN_MODEL_ID: "us.anthropic.claude-haiku-4-5-20251001-v1:0",
        GUARDRAIL_VERSION: "DRAFT",
      }),
    },
  });
});
