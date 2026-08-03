import * as path from "node:path";
import * as cdk from "aws-cdk-lib/core";
import * as apigateway from "aws-cdk-lib/aws-apigateway";
import * as cloudwatch from "aws-cdk-lib/aws-cloudwatch";
import * as cloudwatchActions from "aws-cdk-lib/aws-cloudwatch-actions";
import * as ec2 from "aws-cdk-lib/aws-ec2";
import * as efs from "aws-cdk-lib/aws-efs";
import * as iam from "aws-cdk-lib/aws-iam";
import * as lambda from "aws-cdk-lib/aws-lambda";
import { NodejsFunction } from "aws-cdk-lib/aws-lambda-nodejs";
import * as logs from "aws-cdk-lib/aws-logs";
import * as s3 from "aws-cdk-lib/aws-s3";
import * as sns from "aws-cdk-lib/aws-sns";
import * as snsSubscriptions from "aws-cdk-lib/aws-sns-subscriptions";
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
  /** Appended to physical resource names to keep prod from colliding with
   * dev's already-deployed, unsuffixed physical names (e.g. "-prod", ""
   * for dev) — see bin/infra.ts. */
  readonly physicalNameSuffix: string;
  /** Email address that receives error alarm notifications (both Lambdas'
   * caught-exception logs, and API Gateway 5xx responses). */
  readonly alertEmail: string;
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
   * Foods + SR Legacy — see backend/scripts/ingestUsdaFoodSnapshot.ts).
   * Phase 13 (2026-07-23): this bucket is no longer read directly by the
   * request path — `usdaSnapshotReaderFn` below reads the snapshot from
   * its EFS mount instead, which is what actually fixed the cold-start
   * timeout (downloading the real ~1.0GB object into /tmp on every cold
   * start never completed in time, even at Lambda's memory maximum — see
   * backend/README.md's "Phase 13" section for the incident). This bucket
   * is now purely the upload target for `npm run ingest:usda`'s output;
   * `usdaSnapshotReaderFn`'s `sync` operation copies from here onto EFS. */
  public readonly usdaSnapshotBucket: s3.Bucket;
  /** Phase 13: VPC+EFS-attached Lambda with no internet egress (so no NAT
   * Gateway is needed — see infra/README.md). Serves `search`/`detail`
   * snapshot lookups (invoked synchronously by `apiHandler`, see
   * usdaClient.ts) and a `sync` operation (invoked manually via `aws
   * lambda invoke` after a re-ingest, see infra/README.md's runbook) that
   * copies the snapshot from `usdaSnapshotBucket` onto the EFS mount. */
  public readonly usdaSnapshotReaderFn: NodejsFunction;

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
    const usdaSnapshotEfsPath = "/mnt/usda-snapshot/usda-branded-foods.sqlite";

    // Phase 13: a minimal VPC purely to host the EFS mount target and the
    // snapshot-reader Lambda's ENI. natGateways: 0 + PRIVATE_ISOLATED
    // subnets is the deliberate cost-avoidance choice here — this app has
    // a hard $3/user/month ceiling, and a NAT Gateway alone (~$32-45/month
    // flat, regardless of traffic) would blow that on its own. The reader
    // Lambda below never needs public internet access (it only ever reads
    // its local EFS mount and, for the `sync` operation, S3 — reachable
    // via the gateway endpoint below with no NAT required), so isolated
    // subnets are sufficient. Two AZs for EFS's standard multi-AZ
    // redundancy (owner-confirmed 2026-07-23 over the cheaper-but-
    // single-AZ "One Zone" storage class — the cost delta at this
    // snapshot's size is cents/month either way).
    const usdaVpc = new ec2.Vpc(this, "UsdaSnapshotVpc", {
      maxAzs: 2,
      natGateways: 0,
      subnetConfiguration: [
        { name: "isolated", subnetType: ec2.SubnetType.PRIVATE_ISOLATED, cidrMask: 24 },
      ],
    });
    // Free — lets the isolated (no-NAT, no-IGW) subnets reach S3 for the
    // `sync` operation without any internet path at all.
    usdaVpc.addGatewayEndpoint("UsdaSnapshotS3Endpoint", {
      service: ec2.GatewayVpcEndpointAwsService.S3,
    });

    // NFS ingress (2049) from the reader Lambda's security group onto this
    // one is wired automatically by NodejsFunction's `filesystem` prop
    // below (CDK calls `connections.allowDefaultPortFrom` under the hood)
    // — no manual ingress/egress rule needed here.
    const usdaSnapshotEfsSecurityGroup = new ec2.SecurityGroup(this, "UsdaSnapshotEfsSecurityGroup", {
      vpc: usdaVpc,
      description: "Allows NFS (2049) from the USDA snapshot-reader Lambda only.",
      allowAllOutbound: false,
    });
    // `allowAllOutbound` (rather than a locked-down egress list) is safe
    // here specifically because this SG only ever attaches to a Lambda in
    // an isolated subnet with no NAT Gateway and no internet gateway route
    // — the subnet's route table (not this SG) is what actually bounds
    // reachability to EFS + the S3 gateway endpoint below; there is
    // nowhere else outbound traffic could go regardless of SG rules.
    const usdaSnapshotReaderSecurityGroup = new ec2.SecurityGroup(this, "UsdaSnapshotReaderSecurityGroup", {
      vpc: usdaVpc,
      description: "USDA snapshot-reader Lambda - isolated subnet has no route to anywhere but EFS/S3 regardless.",
      allowAllOutbound: true,
    });

    // Regional (multi-AZ) EFS — RETAIN for the same reason as the S3
    // bucket above (rebuilding means re-running the multi-hour ingest).
    const usdaSnapshotEfs = new efs.FileSystem(this, "UsdaSnapshotEfs", {
      vpc: usdaVpc,
      vpcSubnets: { subnetType: ec2.SubnetType.PRIVATE_ISOLATED },
      securityGroup: usdaSnapshotEfsSecurityGroup,
      encrypted: true,
      throughputMode: efs.ThroughputMode.BURSTING,
      removalPolicy: cdk.RemovalPolicy.RETAIN,
    });
    const usdaSnapshotAccessPoint = usdaSnapshotEfs.addAccessPoint("UsdaSnapshotAccessPoint", {
      path: "/usda-snapshot",
      createAcl: { ownerUid: "1001", ownerGid: "1001", permissions: "750" },
      posixUser: { uid: "1001", gid: "1001" },
    });

    this.apiHandler = new NodejsFunction(this, "ApiHandler", {
      functionName: `diet-app-api-handler${props.physicalNameSuffix}`,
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
        // Phase 13: USDA_SNAPSHOT_READER_FUNCTION_NAME is added below via
        // addEnvironment once usdaSnapshotReaderFn exists (its name isn't
        // known yet at this point in the constructor). usdaClient.ts
        // invokes that Lambda for every USDA lookup when it's set, falling
        // back to the live API on any failure. apiHandler itself no longer
        // reads USDA_SNAPSHOT_S3_BUCKET/KEY directly (that was the
        // proven-slow path this phase replaces) — those env vars stay
        // unset here.
        //
        // Notifications' plan-gap drip schedule — owner-confirmed
        // (2026-07-24) as a plain env var rather than a Secrets Manager
        // secret, since day-offset numbers aren't sensitive. Change via
        // `aws lambda update-function-configuration --function-name
        // diet-app-api-handler --environment "Variables={...,
        // DRIP_SCHEDULE_DAYS='[2,5,7,10]'}"` (re-supply every existing var,
        // update-function-configuration replaces the whole map) — no app
        // rebuild needed. Served to the client via GET /config.
        DRIP_SCHEDULE_DAYS: JSON.stringify([2, 5, 7, 14]),
      },
    });

    // Least-privilege: read access scoped to exactly this secret.
    props.apiKeysSecret.grantRead(this.apiHandler);

    // Phase 13: VPC+EFS-attached, no internet egress — see the VPC/EFS
    // setup above for the NAT-Gateway-avoidance reasoning.
    this.usdaSnapshotReaderFn = new NodejsFunction(this, "UsdaSnapshotReaderFn", {
      functionName: `diet-app-usda-snapshot-reader${props.physicalNameSuffix}`,
      entry: path.join(__dirname, "../../backend/src/handlers/usdaSnapshotReader.ts"),
      handler: "handler",
      runtime: lambda.Runtime.NODEJS_24_X,
      vpc: usdaVpc,
      vpcSubnets: { subnetType: ec2.SubnetType.PRIVATE_ISOLATED },
      securityGroups: [usdaSnapshotReaderSecurityGroup],
      filesystem: lambda.FileSystem.fromEfsAccessPoint(usdaSnapshotAccessPoint, "/mnt/usda-snapshot"),
      // Sized for the rare `sync` operation (streaming the ~1.0GB snapshot
      // from S3 onto EFS over NFS), not the common `search`/`detail` path —
      // Lambda bills by GB-seconds actually consumed, so this costs
      // nothing extra on the fast path. Tune based on real `sync` timings
      // (see infra/README.md's runbook) if 5 minutes proves too tight.
      memorySize: 1769,
      timeout: cdk.Duration.minutes(5),
      bundling: {
        minify: true,
        sourceMap: true,
      },
      environment: {
        USDA_SNAPSHOT_LOCAL_PATH: usdaSnapshotEfsPath,
        USDA_SNAPSHOT_S3_BUCKET: this.usdaSnapshotBucket.bucketName,
        USDA_SNAPSHOT_S3_KEY: usdaSnapshotKey,
      },
    });
    // Least-privilege: read-only, scoped to exactly this bucket — only
    // used by the `sync` operation.
    this.usdaSnapshotBucket.grantRead(this.usdaSnapshotReaderFn);
    // Least-privilege: apiHandler may invoke exactly this function (for
    // `search`/`detail`) — the `sync` operation is only ever triggered by
    // a developer's own AWS CLI credentials, never by apiHandler's code.
    this.usdaSnapshotReaderFn.grantInvoke(this.apiHandler);
    this.apiHandler.addEnvironment("USDA_SNAPSHOT_READER_FUNCTION_NAME", this.usdaSnapshotReaderFn.functionName);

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
        // /explain and /suggest each invoke Bedrock (real per-call cost,
        // unlike the free USDA/health/config routes above) — a tighter
        // per-route ceiling than the API-wide default bounds sustained
        // abuse within that wider throttle from running up steady Bedrock
        // spend (security review, 2026-08-03). No legitimate client flow
        // fires either route faster than this: /explain is cached
        // per-input client-side, and /suggest is a single-turn, one-shot
        // interaction.
        methodOptions: {
          "/explain/POST": {
            throttlingRateLimit: 3,
            throttlingBurstLimit: 5,
          },
          "/suggest/POST": {
            throttlingRateLimit: 3,
            throttlingBurstLimit: 5,
          },
        },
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

    // Notifications: serves DRIP_SCHEDULE_DAYS (see the env var above) so
    // the owner can retune the plan-gap drip cadence without an app
    // rebuild. Same zero-input shape as /health.
    const config = this.api.root.addResource("config");
    config.addMethod("GET", new apigateway.LambdaIntegration(this.apiHandler), {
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
      description: "Step 1/2 after npm run ingest:usda: upload the fresh snapshot to S3",
    });

    new cdk.CfnOutput(this, "UsdaSnapshotSyncCommand", {
      value: `aws lambda invoke --function-name ${this.usdaSnapshotReaderFn.functionName} --payload '{"operation":"sync"}' --cli-binary-format raw-in-base64-out /tmp/usda-snapshot-sync-result.json && cat /tmp/usda-snapshot-sync-result.json`,
      description: "Step 2/2: copy the just-uploaded S3 snapshot onto the EFS mount the reader Lambda serves from",
    });

    // Error alerting: one SNS topic, subscribed by email, fed by five
    // alarms covering both "the Lambda ran but our own try/catch caught and
    // logged an exception" (the common case — see the `console.error`
    // calls in api.ts/usdaSnapshotReader.ts) and "the Lambda platform
    // itself failed the invocation" (uncaught exception, timeout, OOM —
    // Lambda's built-in Errors metric, which the try/catch case above never
    // trips since a caught exception still returns a normal 502 response).
    // A fifth alarm watches API Gateway 5xx directly, which is the closest
    // signal to "what did the user's request actually see."
    const alertTopic = new sns.Topic(this, "ErrorAlertTopic", {
      topicName: `diet-app-error-alerts${props.physicalNameSuffix}`,
      displayName: "Convita backend error alerts",
    });
    alertTopic.addSubscription(new snsSubscriptions.EmailSubscription(props.alertEmail));

    const alarmAction = new cloudwatchActions.SnsAction(alertTopic);

    const apiHandlerCaughtExceptions = this.apiHandler.logGroup.addMetricFilter(
      "ApiHandlerCaughtExceptionsFilter",
      {
        metricNamespace: "DietApp",
        metricName: `ApiHandlerCaughtExceptions${props.physicalNameSuffix}`,
        filterPattern: logs.FilterPattern.literal('"Handler error"'),
        metricValue: "1",
      },
    );
    new cloudwatch.Alarm(this, "ApiHandlerCaughtExceptionsAlarm", {
      alarmName: `diet-app-api-handler-caught-exceptions${props.physicalNameSuffix}`,
      alarmDescription: "apiHandler's own try/catch logged an exception (see api.ts) — request still returned a 502 to the client.",
      metric: apiHandlerCaughtExceptions.metric({ statistic: "Sum", period: cdk.Duration.minutes(5) }),
      threshold: 1,
      evaluationPeriods: 1,
      treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
    }).addAlarmAction(alarmAction);

    const usdaReaderCaughtExceptions = this.usdaSnapshotReaderFn.logGroup.addMetricFilter(
      "UsdaSnapshotReaderCaughtExceptionsFilter",
      {
        metricNamespace: "DietApp",
        metricName: `UsdaSnapshotReaderCaughtExceptions${props.physicalNameSuffix}`,
        filterPattern: logs.FilterPattern.literal('"usdaSnapshotReader error"'),
        metricValue: "1",
      },
    );
    new cloudwatch.Alarm(this, "UsdaSnapshotReaderCaughtExceptionsAlarm", {
      alarmName: `diet-app-usda-snapshot-reader-caught-exceptions${props.physicalNameSuffix}`,
      alarmDescription: "usdaSnapshotReaderFn's own try/catch logged an exception (see usdaSnapshotReader.ts).",
      metric: usdaReaderCaughtExceptions.metric({ statistic: "Sum", period: cdk.Duration.minutes(5) }),
      threshold: 1,
      evaluationPeriods: 1,
      treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
    }).addAlarmAction(alarmAction);

    new cloudwatch.Alarm(this, "ApiHandlerPlatformErrorsAlarm", {
      alarmName: `diet-app-api-handler-platform-errors${props.physicalNameSuffix}`,
      alarmDescription: "apiHandler invocation failed at the Lambda platform level (uncaught exception, timeout, or out-of-memory) — distinct from a caught-and-logged exception.",
      metric: this.apiHandler.metricErrors({ statistic: "Sum", period: cdk.Duration.minutes(5) }),
      threshold: 1,
      evaluationPeriods: 1,
      treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
    }).addAlarmAction(alarmAction);

    new cloudwatch.Alarm(this, "UsdaSnapshotReaderPlatformErrorsAlarm", {
      alarmName: `diet-app-usda-snapshot-reader-platform-errors${props.physicalNameSuffix}`,
      alarmDescription: "usdaSnapshotReaderFn invocation failed at the Lambda platform level (uncaught exception, timeout, or out-of-memory).",
      metric: this.usdaSnapshotReaderFn.metricErrors({ statistic: "Sum", period: cdk.Duration.minutes(5) }),
      threshold: 1,
      evaluationPeriods: 1,
      treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
    }).addAlarmAction(alarmAction);

    new cloudwatch.Alarm(this, "Api5xxAlarm", {
      alarmName: `diet-app-api-5xx${props.physicalNameSuffix}`,
      alarmDescription: "API Gateway returned a 5xx to a client — the closest signal to what the app's user actually saw.",
      metric: this.api.metricServerError({ statistic: "Sum", period: cdk.Duration.minutes(5) }),
      threshold: 1,
      evaluationPeriods: 1,
      treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
    }).addAlarmAction(alarmAction);
  }
}
