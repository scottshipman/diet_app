import * as path from "node:path";
import * as cdk from "aws-cdk-lib/core";
import * as apigateway from "aws-cdk-lib/aws-apigateway";
import * as iam from "aws-cdk-lib/aws-iam";
import * as lambda from "aws-cdk-lib/aws-lambda";
import { NodejsFunction } from "aws-cdk-lib/aws-lambda-nodejs";
import * as s3 from "aws-cdk-lib/aws-s3";
import type * as secretsmanager from "aws-cdk-lib/aws-secretsmanager";
import type * as bedrock from "aws-cdk-lib/aws-bedrock";
import { Construct } from "constructs";

export interface BackendStackProps extends cdk.StackProps {
  /** Secret the Lambda execution role is granted read access to. */
  readonly apiKeysSecret: secretsmanager.ISecret;
  /** Guardrail the Lambda is granted permission to apply/reference. Not
   * called from any route yet (Phase 7 wires the live prompt) — granted now
   * so no IAM change is needed when that lands. */
  readonly guardrail: bedrock.CfnGuardrail;
}

/**
 * Thin stateless Lambda + API Gateway proxy.
 *
 * Per the architecture doc: this backend never persists user medical
 * history, symptoms, or tracker data. Its only jobs are (1) read secrets,
 * (2) call USDA FoodData Central, (3) call Bedrock, (4) return results.
 *
 * Phase 6 added the real USDA FoodData Central routes. Phase 7 adds the
 * real Bedrock-backed narration route (/explain), behind the guardrail
 * this stack has been granted permission to apply since Phase 6.
 */
export class BackendStack extends cdk.Stack {
  public readonly api: apigateway.RestApi;
  public readonly apiHandler: NodejsFunction;
  /** Holds the ingested USDA SQLite snapshot (Branded Foods + Foundation
   * Foods + SR Legacy — see backend/scripts/ingestUsdaFoodSnapshot.ts) —
   * when populated, the Lambda downloads it into /tmp on cold start and
   * queries it locally instead of calling FoodData Central live.
   * **Deliberately kept empty as of 2026-07-22** — the real snapshot
   * (~1.0GB) can't be downloaded+opened within Lambda's request timeout
   * on a cold start (confirmed even at Lambda's memory maximum), so the
   * owner chose to park this and keep the live-API path as the actual
   * implementation for now. `usdaClient.ts` always falls back to the
   * live API when this bucket is empty, so the bucket/IAM grant/env vars
   * stay harmlessly in place. See backend/README.md "USDA snapshot
   * ingestion" for the incident writeup and the Phase 13 follow-up note. */
  public readonly usdaSnapshotBucket: s3.Bucket;

  constructor(scope: Construct, id: string, props: BackendStackProps) {
    super(scope, id, props);

    // Rebuilding the snapshot means re-running a multi-hour bulk ingestion
    // against a multi-GB USDA download — RETAIN so an accidental stack
    // deletion doesn't also throw that work away.
    this.usdaSnapshotBucket = new s3.Bucket(this, "UsdaSnapshotBucket", {
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      removalPolicy: cdk.RemovalPolicy.RETAIN,
    });
    const usdaSnapshotKey = "usda-branded-foods.sqlite";

    this.apiHandler = new NodejsFunction(this, "ApiHandler", {
      functionName: "diet-app-api-handler",
      entry: path.join(
        __dirname,
        "../../backend/src/handlers/api.ts",
      ),
      handler: "handler",
      runtime: lambda.Runtime.NODEJS_24_X,
      // Back to the original 256MB/10s (2026-07-22) — right-sized for
      // what's actually running: live per-request USDA FoodData Central
      // + Bedrock calls, no local file to download/open. Briefly bumped
      // as high as 10240MB/28s while chasing a snapshot cold-start
      // timeout (downloading+opening the real ~1.0GB USDA SQLite
      // snapshot from S3 didn't finish even at Lambda's memory max, with
      // only ~1.25GB ever used regardless of the ceiling — ruling out
      // memory/CPU as the bottleneck) — reverted once the owner decided
      // to keep the live-API path as the actual implementation for now
      // rather than keep chasing that fix. See backend/README.md "USDA
      // snapshot ingestion" for the full incident writeup and the
      // Phase 13 note this deferred to.
      memorySize: 256,
      timeout: cdk.Duration.seconds(10),
      bundling: {
        minify: true,
        sourceMap: true,
      },
      environment: {
        API_KEYS_SECRET_ARN: props.apiKeysSecret.secretArn,
        // Cheapest/fastest Claude model, already confirmed working live via
        // Bedrock (Phase 0) — owner's explicit choice for narration text
        // that's short and templated-in-spirit, not open-ended reasoning.
        EXPLAIN_MODEL_ID: "us.anthropic.claude-haiku-4-5-20251001-v1:0",
        GUARDRAIL_ID: props.guardrail.attrGuardrailId,
        // DRAFT until the guardrail is deliberately published/pinned to a
        // numbered version — see infra/README.md if that becomes necessary.
        GUARDRAIL_VERSION: "DRAFT",
        // usdaClient.ts/usdaSnapshotStore.ts: when the object at this
        // bucket/key exists, USDA lookups are served from it instead of
        // calling FoodData Central live. Harmless to set before the first
        // snapshot upload — a missing object just means the live-API
        // fallback keeps being used.
        USDA_SNAPSHOT_S3_BUCKET: this.usdaSnapshotBucket.bucketName,
        USDA_SNAPSHOT_S3_KEY: usdaSnapshotKey,
      },
    });

    // Least-privilege: read access scoped to exactly this secret.
    props.apiKeysSecret.grantRead(this.apiHandler);

    // Least-privilege: read-only, scoped to exactly this bucket.
    this.usdaSnapshotBucket.grantRead(this.apiHandler);

    // Least-privilege: invoke access scoped to the Anthropic model family
    // only (not all Bedrock providers). The specific model is pinned in
    // Phase 6/7 once the narration model is chosen — this wildcard is
    // deliberately broad only within the Anthropic namespace as an interim
    // default.
    //
    // Current-generation Claude models on Bedrock require invocation via a
    // cross-region inference profile (direct on-demand foundation-model
    // invocation returns ValidationException) — confirmed by testing
    // against a live account. A "us."-prefixed profile's underlying
    // invocation can land in any of us-east-1/us-east-2/us-west-2, so the
    // execution role needs both the inference-profile resource itself and
    // the foundation-model resources in every region the profile spans —
    // not just this stack's deploy region.
    this.apiHandler.addToRolePolicy(
      new iam.PolicyStatement({
        sid: "InvokeAnthropicBedrockModels",
        actions: ["bedrock:InvokeModel", "bedrock:InvokeModelWithResponseStream"],
        resources: [
          `arn:${cdk.Aws.PARTITION}:bedrock:${this.region}:${this.account}:inference-profile/us.anthropic.*`,
          `arn:${cdk.Aws.PARTITION}:bedrock:us-east-1::foundation-model/anthropic.*`,
          `arn:${cdk.Aws.PARTITION}:bedrock:us-east-2::foundation-model/anthropic.*`,
          `arn:${cdk.Aws.PARTITION}:bedrock:us-west-2::foundation-model/anthropic.*`,
        ],
      }),
    );

    // Least-privilege: apply exactly this guardrail. Not called from any
    // route yet — granted now (Phase 6) so Phase 7's live prompt needs no
    // IAM change, only a code change.
    this.apiHandler.addToRolePolicy(
      new iam.PolicyStatement({
        sid: "ApplyDietAppGuardrail",
        actions: ["bedrock:ApplyGuardrail"],
        resources: [props.guardrail.attrGuardrailArn],
      }),
    );

    this.api = new apigateway.RestApi(this, "DietAppApi", {
      restApiName: "diet-app-api",
      description:
        "Thin proxy: USDA FoodData Central lookups + Bedrock invocations. IAM-authorized only (Cognito unauthenticated identity pool temporary credentials) — no static API key ships in the client.",
      deployOptions: {
        stageName: "prod",
        throttlingRateLimit: 10,
        throttlingBurstLimit: 20,
      },
      defaultCorsPreflightOptions: {
        allowOrigins: apigateway.Cors.ALL_ORIGINS,
        allowMethods: apigateway.Cors.ALL_METHODS,
      },
    });

    // Phase 0 placeholder route, kept as a lightweight liveness check.
    const health = this.api.root.addResource("health");
    health.addMethod("GET", new apigateway.LambdaIntegration(this.apiHandler), {
      authorizationType: apigateway.AuthorizationType.IAM,
    });

    // Phase 6: real USDA FoodData Central routes, behind the same
    // NutrientDataProvider interface the client already depends on.
    // /explain and /suggest (Bedrock-backed) are added in Phase 7/8.
    const usda = this.api.root.addResource("usda");

    const usdaSearch = usda.addResource("search");
    usdaSearch.addMethod("GET", new apigateway.LambdaIntegration(this.apiHandler), {
      authorizationType: apigateway.AuthorizationType.IAM,
    });

    const usdaFood = usda.addResource("food").addResource("{fdcId}");
    usdaFood.addMethod("GET", new apigateway.LambdaIntegration(this.apiHandler), {
      authorizationType: apigateway.AuthorizationType.IAM,
    });

    // Phase 7: real Bedrock-backed narration, behind the same
    // ExplanationProvider interface the client depends on.
    const explain = this.api.root.addResource("explain");
    explain.addMethod("POST", new apigateway.LambdaIntegration(this.apiHandler), {
      authorizationType: apigateway.AuthorizationType.IAM,
    });

    // Phase 8: conversational meal suggestion — selects/narrates from a
    // client-pre-filtered candidate list only (see MealSuggestionProvider),
    // behind the same guardrail and IAM policy already granted above (no
    // new IAM statement needed, same Anthropic model family + guardrail).
    const suggest = this.api.root.addResource("suggest");
    suggest.addMethod("POST", new apigateway.LambdaIntegration(this.apiHandler), {
      authorizationType: apigateway.AuthorizationType.IAM,
    });

    new cdk.CfnOutput(this, "ApiUrl", {
      value: this.api.url,
      description: "Base URL of the diet-app API Gateway (IAM-authorized)",
    });

    new cdk.CfnOutput(this, "UsdaSnapshotUploadCommand", {
      value: `aws s3 cp usda-branded-foods.sqlite s3://${this.usdaSnapshotBucket.bucketName}/${usdaSnapshotKey}`,
      description: "Run after backend/scripts/ingestUsdaBrandedFoods.ts to publish/refresh the USDA snapshot",
    });
  }
}
