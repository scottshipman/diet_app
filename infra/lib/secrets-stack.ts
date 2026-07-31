import * as cdk from "aws-cdk-lib/core";
import * as secretsmanager from "aws-cdk-lib/aws-secretsmanager";
import { Construct } from "constructs";

/**
 * Holds every third-party API key the backend needs (USDA FoodData Central
 * now; Edamam/Spoonacular reserved for the Pro tier). The Lambda in
 * BackendStack reads this at runtime — no key ever ships in the mobile
 * client or gets committed to source control.
 *
 * Values here are placeholders only. Load the real USDA key with:
 *   aws secretsmanager put-secret-value \
 *     --secret-id diet-app/api-keys<physicalNameSuffix> \
 *     --secret-string '{"USDA_FDC_API_KEY":"<real key>","EDAMAM_API_KEY":"","SPOONACULAR_API_KEY":""}'
 * (physicalNameSuffix is "" for dev, "-prod" for prod — see bin/infra.ts)
 */
export interface SecretsStackProps extends cdk.StackProps {
  /** Appended to physical resource names to keep prod from colliding with
   * dev's already-deployed, unsuffixed physical names (e.g. "-prod", ""
   * for dev) — see bin/infra.ts. */
  readonly physicalNameSuffix: string;
}

export class SecretsStack extends cdk.Stack {
  public readonly apiKeysSecret: secretsmanager.Secret;

  constructor(scope: Construct, id: string, props: SecretsStackProps) {
    super(scope, id, props);

    this.apiKeysSecret = new secretsmanager.Secret(this, "ApiKeysSecret", {
      secretName: `diet-app/api-keys${props.physicalNameSuffix}`,
      description:
        "Third-party API keys for the diet-app backend proxy (USDA FDC now; Edamam/Spoonacular reserved for Pro tier). Read by Lambda at runtime only.",
      // Placeholder values — real keys are loaded manually via the AWS CLI
      // or console, never through CDK/source control.
      secretObjectValue: {
        USDA_FDC_API_KEY: cdk.SecretValue.unsafePlainText("REPLACE_ME"),
        EDAMAM_API_KEY: cdk.SecretValue.unsafePlainText(""),
        SPOONACULAR_API_KEY: cdk.SecretValue.unsafePlainText(""),
      },
      removalPolicy: cdk.RemovalPolicy.RETAIN,
    });

    new cdk.CfnOutput(this, "ApiKeysSecretArn", {
      value: this.apiKeysSecret.secretArn,
      description: `Secrets Manager ARN for diet-app/api-keys${props.physicalNameSuffix}`,
    });
  }
}
