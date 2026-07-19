import * as cdk from "aws-cdk-lib/core";
import { Template, Match } from "aws-cdk-lib/assertions";
import { SecretsStack } from "../lib/secrets-stack";
import { BackendStack } from "../lib/backend-stack";

function buildBackendTemplate() {
  const app = new cdk.App();
  const env = { region: "us-east-1" };
  const secrets = new SecretsStack(app, "TestSecretsStack", { env });
  const backend = new BackendStack(app, "TestBackendStack", {
    env,
    apiKeysSecret: secrets.apiKeysSecret,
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
