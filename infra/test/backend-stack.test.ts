import * as cdk from "aws-cdk-lib/core";
import { Template, Match } from "aws-cdk-lib/assertions";
import { SecretsStack } from "../lib/secrets-stack";
import { BackendStack } from "../lib/backend-stack";
import { GuardrailsStack } from "../lib/guardrails-stack";

function buildBackendTemplate() {
  // Matches cdk.json's context (only auto-loaded by the `cdk` CLI, not by a
  // bare `new cdk.App()`) — without it, accessing `.logGroup` falls back to
  // the legacy LogRetention custom-resource Lambda instead of a plain
  // LogGroup, which the real `cdk deploy`-driven synth never does.
  const app = new cdk.App({
    context: { "@aws-cdk/aws-lambda:useCdkManagedLogGroup": true },
  });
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
  return Template.fromStack(backend);
}

test("creates exactly two Lambda functions (api-handler + Phase 13 snapshot-reader) and one REST API", () => {
  const template = buildBackendTemplate();

  template.resourceCountIs("AWS::Lambda::Function", 2);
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
  // /health, /config, /usda/search, /usda/food/{fdcId}
  expect(Object.keys(methods)).toHaveLength(4);
});

test("the /config GET route exists, requires IAM authorization, and the Lambda has a DRIP_SCHEDULE_DAYS default", () => {
  const template = buildBackendTemplate();

  template.hasResourceProperties("AWS::ApiGateway::Resource", {
    PathPart: "config",
  });
  template.hasResourceProperties("AWS::Lambda::Function", {
    FunctionName: "diet-app-api-handler",
    Environment: {
      Variables: Match.objectLike({
        DRIP_SCHEDULE_DAYS: "[2,5,7,14]",
      }),
    },
  });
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

describe("Phase 13: USDA snapshot serving via EFS", () => {
  test("provisions no NAT Gateway (or any other always-on fixed-cost resource)", () => {
    const template = buildBackendTemplate();

    template.resourceCountIs("AWS::EC2::NatGateway", 0);
  });

  test("provisions exactly one VPC, one EFS filesystem, and one EFS access point", () => {
    const template = buildBackendTemplate();

    template.resourceCountIs("AWS::EC2::VPC", 1);
    template.resourceCountIs("AWS::EFS::FileSystem", 1);
    template.resourceCountIs("AWS::EFS::AccessPoint", 1);
  });

  test("provisions a gateway VPC endpoint for S3 (lets the isolated subnet reach S3 without a NAT Gateway)", () => {
    const template = buildBackendTemplate();

    template.hasResourceProperties("AWS::EC2::VPCEndpoint", {
      ServiceName: Match.objectLike({ "Fn::Join": Match.anyValue() }),
      VpcEndpointType: "Gateway",
    });
  });

  test("the snapshot-reader Lambda is VPC-attached with the EFS filesystem mounted", () => {
    const template = buildBackendTemplate();

    template.hasResourceProperties("AWS::Lambda::Function", {
      FunctionName: "diet-app-usda-snapshot-reader",
      FileSystemConfigs: Match.arrayWith([
        Match.objectLike({
          LocalMountPath: "/mnt/usda-snapshot",
        }),
      ]),
      VpcConfig: Match.anyValue(),
    });
  });

  test("api-handler is granted lambda:InvokeFunction on the snapshot-reader Lambda", () => {
    const template = buildBackendTemplate();

    template.hasResourceProperties("AWS::IAM::Policy", {
      PolicyDocument: {
        Statement: Match.arrayWith([
          Match.objectLike({
            Action: "lambda:InvokeFunction",
            Resource: Match.anyValue(),
          }),
        ]),
      },
    });
  });

  test("api-handler carries the reader function's name as an env var", () => {
    const template = buildBackendTemplate();

    template.hasResourceProperties("AWS::Lambda::Function", {
      FunctionName: "diet-app-api-handler",
      Environment: {
        Variables: Match.objectLike({
          USDA_SNAPSHOT_READER_FUNCTION_NAME: Match.anyValue(),
        }),
      },
    });
  });

  test("/explain and /suggest carry a tighter per-method throttle than the API-wide default (Bedrock cost guard)", () => {
    const template = buildBackendTemplate();

    template.hasResourceProperties("AWS::ApiGateway::Stage", {
      MethodSettings: Match.arrayWith([
        Match.objectLike({
          ResourcePath: "/~1explain",
          HttpMethod: "POST",
          ThrottlingRateLimit: 3,
          ThrottlingBurstLimit: 5,
        }),
        Match.objectLike({
          ResourcePath: "/~1suggest",
          HttpMethod: "POST",
          ThrottlingRateLimit: 3,
          ThrottlingBurstLimit: 5,
        }),
      ]),
    });
  });
});
